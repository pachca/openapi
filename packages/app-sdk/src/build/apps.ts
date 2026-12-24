// Контракты других приложений (`apps/<имя>.json`): чтение, переменные и типы `_generated/apps.ts`, поле `apps` в `app.json` и сверка с
// функциями, которые приложение открывает сейчас. В сеть этот модуль не ходит: файлы пишет `pachca-app use`.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { APP_NAME, APP_NAME_HINT, type BuiltApp, type BuiltFunctions, type BuiltOtherApp } from '../app.js';

type Schema = Readonly<Record<string, unknown>>;

/** Функция другого приложения в `apps/<имя>.json`. У `job` нет `returns`: вызов возвращает номер задания. */
export interface ContractFunction {
  kind: string;
  docs?: string;
  args: Schema;
  returns?: Schema;
  /** Права сотрудника, которые функция требует от того, кто её вызывает. */
  scopes?: string[];
}

/** Файл `apps/<имя>.json`: приложение и его функции, открытые другим приложениям. `name` и `version` для справки. */
export interface AppContract {
  id: string;
  name?: string;
  version?: number;
  /** id для сборки с `--mode`, без записи режима берётся `id`. */
  modes?: Record<string, string>;
  functions: Record<string, ContractFunction>;
}

export interface Contracts {
  /** Контракты по имени привязки. */
  valid: Record<string, AppContract>;
  /** Файлы `apps/*.json`, которые не контракты: имя и причина. */
  broken: Record<string, string>;
}

/** Имя функции: `модуль.функция`. Только такие ключи чужого контракта попадают в код. */
export const FUNCTION_NAME = /^[A-Za-z][A-Za-z0-9_]*\.[A-Za-z][A-Za-z0-9_]*$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = <T>(o: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(o, key) ? o[key] : undefined);

/** Текст чужого приложения одной строкой: без управляющих символов терминала и знаков, меняющих направление письма. */
export const plainText = (text: unknown): string =>
  String(text ?? '')
    .replace(/[\s\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ')
    .trim();

/** Почему имя привязки не станет переменной в `_generated/apps.ts`. */
export function bindingProblem(name: string): string | null {
  if (!APP_NAME.test(name)) return APP_NAME_HINT;
  try {
    // Код только разбирается: список служебных слов знает сам JavaScript
    new Function(`"use strict"; async () => { const ${name} = 0; }`);
    return null;
  } catch {
    return `${name} это служебное слово JavaScript`;
  }
}

function contractProblem(file: unknown): string | null {
  if (!isObject(file)) return 'не объект JSON';
  if (typeof file.id !== 'string') return 'нет id приложения';
  if (file.modes !== undefined && !(isObject(file.modes) && Object.values(file.modes).every((id) => typeof id === 'string'))) return 'modes это id приложений по режимам';
  if (!isObject(file.functions)) return 'нет functions';
  for (const [fn, f] of Object.entries(file.functions)) {
    if (!FUNCTION_NAME.test(fn)) return 'имя функции это модуль.функция латиницей';
    if (!isObject(f) || typeof f.kind !== 'string' || !isObject(f.args)) return `у функции ${fn} нет kind или args`;
    if (f.kind !== 'job' && !isObject(f.returns)) return `у функции ${fn} нет returns`;
    if (f.scopes !== undefined && !(Array.isArray(f.scopes) && f.scopes.every((s) => typeof s === 'string'))) return `scopes функции ${fn} это список прав`;
  }
  return null;
}

/** Контракты папки. Файл, который не разобрать, ошибка, только когда на его имя ссылается функция: `apps/` могла быть у автора и раньше. */
export function readContracts(dir: string): Contracts {
  const folder = join(dir, 'apps');
  const out: Contracts = { valid: {}, broken: {} };
  if (!existsSync(folder)) return out;
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const name = basename(entry.name, '.json');
    let file: unknown;
    try {
      file = JSON.parse(readFileSync(join(folder, entry.name), 'utf8'));
    } catch {
      out.broken[name] = 'это не JSON';
      continue;
    }
    const problem = contractProblem(file) ?? bindingProblem(name);
    if (problem) out.broken[name] = problem;
    else out.valid[name] = file as unknown as AppContract;
  }
  return out;
}

/** id приложения привязки в этом режиме. */
export const contractId = (contract: AppContract, mode: string): string => own(contract.modes ?? {}, mode) ?? contract.id;

/** Имена функций привязок, которые объявили функции приложения, по имени привязки. */
export function usedFunctions(functions: BuiltFunctions, side?: 'user' | 'bot'): Map<string, Set<string>> {
  const used = new Map<string, Set<string>>();
  for (const f of Object.values(functions)) {
    for (const [app, sides] of Object.entries(f.apps ?? {})) {
      const names = used.get(app) ?? new Set<string>();
      for (const s of ['user', 'bot'] as const) if (side === undefined || side === s) for (const fn of sides?.[s] ?? []) names.add(fn);
      used.set(app, names);
    }
  }
  return used;
}

/** `apps` в `app.json`: только привязки и функции, которые объявили функции приложения, id по режиму. */
export function builtApps(contracts: Contracts, functions: BuiltFunctions, mode: string): BuiltApp['apps'] {
  const out: Record<string, BuiltOtherApp> = {};
  for (const [app, names] of [...usedFunctions(functions)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const contract = own(contracts.valid, app);
    if (!contract) continue;
    out[app] = {
      id: contractId(contract, mode),
      functions: Object.fromEntries(
        [...names].sort().flatMap((fn) => {
          const f = own(contract.functions, fn);
          if (!f) return [];
          return [[fn, { kind: f.kind, args: f.args, ...(f.kind === 'job' ? {} : { returns: f.returns }), ...(f.scopes?.length ? { scopes: f.scopes } : {}) }]];
        }),
      ),
    };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Файлы контрактов, на которые ссылаются функции, но которые не разобрать. */
export function brokenContracts(contracts: Contracts, functions: BuiltFunctions): string[] {
  const used = usedFunctions(functions);
  return Object.entries(contracts.broken).flatMap(([name, why]) => (used.has(name) ? [`apps/${name}.json: ${why}. Удалите файл и запишите контракт заново: npx pachca-app use <id> --as ${name}`] : []));
}

/** Файлы в `apps/`, которые не нужны ни одной функции: ничего не ломают, но и не работают. */
export function contractWarnings(contracts: Contracts, functions: BuiltFunctions): string[] {
  const used = usedFunctions(functions);
  return [
    ...Object.entries(contracts.broken).flatMap(([name, why]) => (used.has(name) ? [] : [`apps/${name}.json: не контракт приложения (${why}), сборка его не читает`])),
    ...Object.keys(contracts.valid).flatMap((name) => (used.has(name) ? [] : [`apps/${name}.json: функции этого приложения никто не вызывает (apps в объявлении функции)`])),
  ];
}

function tsType(schema: unknown): string {
  if (!isObject(schema)) return 'unknown';
  if (Array.isArray(schema.anyOf)) return schema.anyOf.map(tsType).join(' | ') || 'never';
  switch (schema.type) {
    case 'string':
      return 'string';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'number':
    case 'integer':
      return 'number';
    case 'array':
      return `Array<${tsType(schema.items)}>`;
    case 'object': {
      if (!isObject(schema.properties)) return 'Record<string, unknown>';
      const required = new Set(Array.isArray(schema.required) ? schema.required : []);
      const fields = Object.entries(schema.properties).map(([k, s]) => `${JSON.stringify(k)}${required.has(k) ? '' : '?'}: ${tsType(s)}`);
      return fields.length ? `{ ${fields.join('; ')} }` : 'Record<string, never>';
    }
    default:
      return 'unknown';
  }
}

const comment = (text: unknown) => plainText(text).replaceAll('*/', '* /');

/**
 * Текст `_generated/apps.ts` после заголовка: типы функций и переменная каждой привязки. Чужие имена и описания попадают в него
 * только строками и комментарием, имя переменной проверяет `bindingProblem`. Переменная есть и у файла, который не разобрать: сборка
 * доходит до `brokenContracts`, и он называет причину.
 */
export function contractTypes(contracts: Contracts): string {
  const apps = Object.entries(contracts.valid).map(([name, c]) => {
    const functions = Object.entries(c.functions).map(([fn, f]) => {
      const docs = comment(f.docs);
      return `${docs ? `    /** ${docs} */\n` : ''}    ${JSON.stringify(fn)}: { args: ${tsType(f.args)}; returns: ${f.kind === 'job' ? 'number' : tsType(f.returns)} };\n`;
    });
    return `  ${JSON.stringify(name)}: {\n${functions.join('')}  };\n`;
  });
  const titles = [
    ...Object.entries(contracts.valid).map(([name, c]) => ({ name, title: `Приложение «${comment(c.name ?? name)}»: ctx.apps(${name}).` })),
    ...Object.entries(contracts.broken).flatMap(([name, why]) => (bindingProblem(name) ? [] : [{ name, title: `apps/${name}.json: ${why}.` }])),
  ];
  const vars = titles.map(({ name, title }) => `\n/** ${title} */\nexport const ${name} = { kind: "app", name: ${JSON.stringify(name)} } as const;\n`);
  return `/** Функции других приложений из apps/*.json: аргументы и то, что возвращает вызов (у job номер задания). */\nexport type Apps = {${apps.length ? `\n${apps.join('')}` : ''}};\n${vars.join('')}`;
}

const DESCRIPTION_MAX = 300;
/** Схема аргументов для модели: без служебных полей, чужие описания одной строкой и не длиннее предела. */
function modelSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(modelSchema);
  if (!isObject(schema)) return schema;
  return Object.fromEntries(
    Object.entries(schema).flatMap(([k, v]): [string, unknown][] => {
      if (k.startsWith('x-')) return [];
      if (k === 'description') return [[k, plainText(v).slice(0, DESCRIPTION_MAX)]];
      if (k === 'properties' && isObject(v)) return [[k, Object.fromEntries(Object.entries(v).map(([name, s]) => [name, modelSchema(s)]))]];
      return [[k, modelSchema(v)]];
    }),
  );
}

/** Текст `_generated/app-tools.ts` после заголовка: функции других приложений с описаниями для модели, по константе на приложение. */
export function contractTools(contracts: Contracts): string {
  const apps = Object.entries(contracts.valid).map(([name, c]) => {
    const functions = Object.entries(c.functions).map(([fn, f]) => {
      const description = plainText(f.docs).slice(0, DESCRIPTION_MAX) || fn;
      const returns = f.kind === 'job' ? { type: 'integer', description: 'Номер задания' } : modelSchema(f.returns);
      return `  ${JSON.stringify(fn)}: ${JSON.stringify({ method: fn, description, changes: f.kind !== 'query', schema: modelSchema(f.args), returns })},\n`;
    });
    const title = `Функции приложения «${comment(c.name ?? name)}» для модели: defineTool(${name}Tools["модуль.функция"], …).`;
    return `\n/** ${title} */\nexport const ${name}Tools: ToolsOf<${JSON.stringify(name)}> = {\n${functions.join('')}};\n`;
  });
  if (!apps.length) return 'export {};\n';
  return `import type { ToolSource } from "@pachca/app-sdk/tools";
import type { Apps } from "./apps";

type ToolsOf<A extends keyof Apps> = { readonly [F in keyof Apps[A]]: Apps[A][F] extends { args: infer Args; returns: infer Result } ? ToolSource<Args, Result> : never };
${apps.join('')}`;
}

const COMPARED: ReadonlySet<string> = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'anyOf']);
/** Ключевые слова, правка которых контракт не ломает: описание, ограничения значений (о них скажет `invalid_args`) и ссылки на таблицы соседа. */
export const IGNORED_KEYWORDS: readonly string[] = [
  'description', 'exclusiveMaximum', 'exclusiveMinimum', 'maxItems', 'maxLength', 'maximum', 'minItems', 'minLength', 'minimum', 'multipleOf', 'pattern', 'uniqueItems', 'x-ref', 'x-table',
];
const ignored = new Set(IGNORED_KEYWORDS);

const asSchema = (v: unknown): Schema => (isObject(v) ? v : {});
/** Ключевые слова, которых сверка не знает: у обеих сторон они должны совпадать. */
const rules = (s: Schema) => Object.fromEntries(Object.entries(s).filter(([k]) => !COMPARED.has(k) && !ignored.has(k)));
const variants = (s: Schema): Schema[] => (Array.isArray(s.anyOf) ? s.anyOf.flatMap((m) => variants({ ...rules(s), ...asSchema(m) })) : [s]);
const typeName = (s: Schema) => [...new Set(variants(s).map((v) => (typeof v.type === 'string' ? v.type : 'любой')))].join(' | ');

/** Одинаковый текст у равных значений: порядок ключей объекта не важен. */
const canonical = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : isObject(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : (JSON.stringify(v) ?? '');

/**
 * Любое значение `from` подходит под `to`? Аргументы идут из контракта в живую функцию, результат (`result`) обратно, поэтому
 * лишнее поле у аргументов это ошибка, а у результата нет. Поля и правила сравниваются по алфавиту: первая проблема одна и та же
 * у всех реализаций.
 */
function fits(from: Schema, to: Schema, path: string, result: boolean): string {
  const targets = variants(to);
  for (const f of variants(from)) {
    const same = targets.filter((t) => t.type === undefined || t.type === f.type || (t.type === 'number' && f.type === 'integer'));
    if (!same.length) {
      const [was, now] = result ? [to, from] : [from, to];
      return `${path}: тип был ${typeName(was)}, стал ${typeName(now)}`;
    }
    const problems = same.map((t) => fitsVariant(f, t, path, result));
    if (problems.every((p) => p !== '')) return problems[0]!;
  }
  return '';
}

function fitsVariant(from: Schema, to: Schema, path: string, result: boolean): string {
  const [a, b] = [rules(from), rules(to)];
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    if (canonical(own(a, k)) !== canonical(own(b, k))) return `${path}: изменилось правило ${k}`;
  }
  if (from.type === 'array' && to.type === 'array') return fits(asSchema(from.items), asSchema(to.items), `${path}[]`, result);
  if (from.type !== 'object' || to.type !== 'object') return '';
  const [given, wanted] = [asSchema(from.properties), asSchema(to.properties)];
  const [always, needed] = [from.required, to.required].map((r) => new Set(Array.isArray(r) ? r : []));
  for (const k of [...new Set([...Object.keys(given), ...Object.keys(wanted)])].sort()) {
    const at = `${path}.${k}`;
    if (!Object.hasOwn(wanted, k)) {
      if (!result) return `${at} больше не принимается`;
      continue;
    }
    if (!Object.hasOwn(given, k)) {
      if (result) return `${at} больше не возвращается`;
      if (needed!.has(k)) return `${at} теперь обязателен`;
      continue;
    }
    if (needed!.has(k) && !always!.has(k)) return result ? `${at} теперь может отсутствовать` : `${at} теперь обязателен`;
    const problem = fits(asSchema(given[k]), asSchema(wanted[k]), at, result);
    if (problem) return problem;
  }
  return '';
}

/** Как вызывают функцию: запрос отдельно, задание отдельно, мутация и действие одинаково. */
const callOf = (kind: string) => (kind === 'action' ? 'mutation' : kind);

/** Строка функции, которую сверяют: то, что записано в контракте, или то, что приложение открывает сейчас. */
export interface ContractShape {
  kind: string;
  args?: unknown;
  returns?: unknown;
}

/**
 * Что в живой функции сломает вызов по контракту: первая проблема с путём или пустая строка. Случаи общие с платформой,
 * `contract/apps.json`. У `job` результат не сравнивается: вызов возвращает номер задания.
 */
export function compatible(contract: ContractShape, live: ContractShape): string {
  if (callOf(contract.kind) !== callOf(live.kind)) return `вид был ${contract.kind}, стал ${live.kind}`;
  const args = fits(asSchema(contract.args), asSchema(live.args), 'args', false);
  if (args || contract.kind === 'job') return args;
  return fits(asSchema(live.returns), asSchema(contract.returns), 'returns', true);
}
