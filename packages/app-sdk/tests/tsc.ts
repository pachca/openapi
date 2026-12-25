import { contractTypes, type Contracts } from '../src/build/apps.ts';
// Проверка типов сценариев: один файл, у каждого сценария свои строки, ошибки tsc раскладываются по сценариям.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tscBin } from '../src/build/files.ts';

export interface Typed {
  /** Ошибки вне сценариев: заголовок файла не компилируется. */
  outside: string[];
  /** Ошибки сценария по его номеру. */
  errors: (i: number) => string[];
  /** Ошибки в первой строке сценария (в объявлении). */
  firstLine: (i: number) => string[];
  output: string;
}

/** `header` общий, `cases` по строкам; файл лежит в tests/.<name>/ и не попадает в git. */
export function typecheck(name: string, header: string[], cases: string[][]): Typed {
  const dir = fileURLToPath(new URL(`./.${name}/`, import.meta.url));
  const lines = [...header];
  const ranges: [number, number][] = [];
  for (const c of cases) {
    const start = lines.length + 1;
    lines.push(...c);
    ranges.push([start, lines.length]);
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'cases.ts'), `${lines.join('\n')}\n`);
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ extends: '../../tsconfig.json', include: [], files: ['cases.ts'] }));
  const r = spawnSync(process.execPath, [tscBin(), '-p', join(dir, 'tsconfig.json')], { encoding: 'utf8' });
  const output = `${r.stdout}${r.stderr}`;
  const found = [...output.matchAll(/cases\.ts\((\d+),\d+\): error (TS\d+: .*)/g)].map((m) => ({ line: Number(m[1]), text: m[2]! }));
  const inRange = (i: number) => found.filter((e) => e.line >= ranges[i]![0] && e.line <= ranges[i]![1]);
  return {
    outside: found.filter((e) => !ranges.some(([a, b]) => e.line >= a && e.line <= b)).map((e) => `${e.line}: ${e.text}`),
    errors: (i) => inRange(i).map((e) => e.text),
    firstLine: (i) => inRange(i).filter((e) => e.line === ranges[i]![0]).map((e) => e.text),
    output,
  };
}

/** В одном файле воспроизводим apps.ts и сгенерированные типы без установки SDK. */
export function appTypes(contracts: Contracts): string[] {
  return [
    ...Object.entries(contracts).map(([name, { id }]) => `export const ${name}App = { kind: "app", id: ${JSON.stringify(id)} } as const;`),
    ...contractTypes(contracts).replace('@pachca/app-sdk/server', '../../src/server.ts').replaceAll('import("../apps").', '').trimEnd().split('\n'),
  ];
}
