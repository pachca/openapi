import { artifact, build, SDK_VERSION } from '@pachca/app-sdk/build';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { app, tmp } from './apps.js';

const file = createRequire(import.meta.url).resolve('@pachca/app-sdk/contract/build.json');
const bump =
  'Если платформа его не примет или выполнит иначе, это подъём версии протокола ' +
  '(PROTOCOL и AppProtocol платформы, см. contract/README.md). Намеренное изменение: UPDATE_CONTRACT=1 bun run test';

// Пути модулей в комментариях esbuild зависят от раскладки node_modules, версия SDK от релиза: в эталон они не входят.
function normalized(dir: string) {
  const { static: files, code, app: built, ...rest } = artifact(dir);
  const { sdk, ...app } = built;
  expect(sdk).toBe(SDK_VERSION);
  return { app, ...rest, code: code.replace(/^\/\/ .*\n/gm, ''), static: files };
}

function imports(code: string): string[] {
  const found = [
    ...code.matchAll(/^\s*(?:import|export)\b[^;'"]*?\bfrom\s*["']([^"']+)["']/gm),
    ...code.matchAll(/^\s*import\s*["']([^"']+)["']/gm),
    ...code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
  ].map((m) => m[1]!);
  return [...new Set(found)].sort();
}

async function functionsOf(code: string): Promise<Record<string, { kind?: unknown; handler?: unknown; steps?: Record<string, { handler?: unknown }> }>> {
  const dir = tmp('reference-code');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `code-${Date.now()}.mjs`);
  writeFileSync(path, code);
  return (await import(pathToFileURL(path).href)).functions ?? {};
}

// Текст кода меняет любое обновление сборщика, поэтому код сверяется по тому, на что опирается платформа.
test('совпадает с contract/build.json', async () => {
  await build(app('reference'), { log: () => {} });
  const got = normalized(app('reference'));
  if (process.env.UPDATE_CONTRACT) writeFileSync(file, `${JSON.stringify(got, null, 2)}\n`);
  const { code, ...rest } = got;
  const { code: wantCode, ...want } = JSON.parse(readFileSync(file, 'utf8'));
  expect(rest, `артефакт эталонной сборки изменился. ${bump}`).toStrictEqual(want);
  expect(imports(code), `внешние импорты кода изменились. ${bump}`).toStrictEqual(imports(wantCode));

  const fns = await functionsOf(code);
  expect(Object.keys(fns).sort(), `код экспортирует не те функции. ${bump}`).toStrictEqual(Object.keys(want.app.functions).sort());
  for (const [name, f] of Object.entries(fns)) {
    expect(f.kind, `${name}: вид функции в коде. ${bump}`).toBe(want.app.functions[name].kind);
    expect(typeof f.handler, `${name}: handler в коде. ${bump}`).toBe('function');
    expect(Object.keys(f.steps ?? {}), `${name}: шаги в коде. ${bump}`).toStrictEqual(Object.keys(want.app.functions[name].steps ?? {}));
    for (const [step, s] of Object.entries(f.steps ?? {})) expect(typeof s.handler, `${name}: handler шага ${step}. ${bump}`).toBe('function');
  }
});
