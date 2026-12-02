#!/usr/bin/env node
import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { create, example, examples, sdkBuild, UsageError } from './create.js';
import { OPTIONS } from './options.js';

const USAGE = `npm create @pachca/app@latest <папка> -- --name "Название" [--from <пример>]
npm create @pachca/app@latest -- --list`;

/** Строка на пример: имя для `--from`, название и описание. */
const list = () => examples().map((e) => `${`${e.name} `.padEnd(12)}${e.title}: ${e.description}`);

async function main(): Promise<number> {
  try {
    const { values, positionals } = parseArgs({ options: OPTIONS, allowPositionals: true });
    if (values.list) {
      console.log(list().join('\n'));
      return 0;
    }
    if (values.help) {
      console.error(`${USAGE}\n\nГотовые приложения для --from:\n${list().map((l) => `  ${l}`).join('\n')}`);
      return 0;
    }
    if (positionals.length !== 1) {
      console.error(USAGE);
      return 2;
    }
    const dir = await create(positionals[0]!, { name: values.name, from: values.from });
    const from = values.from === undefined ? undefined : example(values.from);
    const cd = relative(process.cwd(), dir) || '.';
    const sdk = await sdkBuild(dir);
    console.error(`
Приложение готово: ${cd}${from ? `, из примера «${from.title}»` : ''}
${sdk.cliSetupHint()}
  cd ${sdk.quote(cd)}
  npx pachca-app check                  проверка типов, прав и хостов
  npx pachca-app preview                экраны на этом компьютере с примерами из preview.ts
  npx pachca-app ship --mode staging    проверочная копия, открыта только вам
  npx pachca-app ship                   рабочее приложение, после проверки копии

${from ? 'До первой загрузки впишите своё описание в manifest.ts: сейчас там описание примера.\n' : ''}Как устроено приложение и что можно в коде, написано в ${cd}/AGENTS.md.`);
    return 0;
  } catch (e) {
    console.error(`\n${(e as Error).message}\n\n${USAGE}`);
    // коды как у pachca-app: 2 неверный вызов (флаги, имя примера)
    const parse = e instanceof TypeError && 'code' in e && String(e.code).startsWith('ERR_PARSE_ARGS');
    return parse || e instanceof UsageError ? 2 : 1;
  }
}

process.exitCode = await main();
