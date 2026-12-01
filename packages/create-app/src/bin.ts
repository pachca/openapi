#!/usr/bin/env node
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { create, sdkBuild } from './create.js';

const USAGE = 'npm create @pachca/app@latest <папка> -- --name "Название"';

try {
  const { values, positionals } = parseArgs({ options: { name: { type: 'string' }, help: { type: 'boolean', short: 'h' } }, allowPositionals: true });
  if (values.help || positionals.length !== 1) {
    console.error(USAGE);
    process.exit(values.help ? 0 : 2);
  }
  const dir = await create(positionals[0]!, { name: values.name });
  const cd = relative(process.cwd(), dir) || '.';
  const sdk = await sdkBuild(dir);
  console.error(`
Приложение готово: ${cd}
${sdk.cliSetupHint()}
  cd ${sdk.quote(cd)}
  npx pachca-app check                  проверка типов, прав и хостов
  npx pachca-app ship --mode staging    проверочная копия, открыта только вам
  npx pachca-app ship                   рабочее приложение, после проверки копии

Как устроено приложение и что можно в коде, написано в ${cd}/AGENTS.md.`);
} catch (e) {
  console.error(`\n${(e as Error).message}\n\n${USAGE}`);
  // коды как у pachca-app: 2 неверные флаги
  process.exit(e instanceof TypeError && 'code' in e && String(e.code).startsWith('ERR_PARSE_ARGS') ? 2 : 1);
}
