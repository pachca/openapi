import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppFunctionContract } from '../generated/pachca.js';
import { BuildError, nodeBundle } from './internal.js';
import { handleOf } from '../apps.js';
import { APP_ID, APP_NAME, APP_NAME_HINT, handlersOf, type BuiltApp, type BuiltFunctions, type BuiltOtherApp } from '../app.js';
import type { Problem } from '../problems.js';

type Schema = Readonly<Record<string, unknown>>;

/** Функция другого приложения. У `job` в `returns` итог задания: его отдаёт `ctx.job.call`. */
export interface ContractFunction {
  kind: string;
  docs?: string;
  args: Schema;
  returns: Schema;
  errors?: string[];
  /** Права сотрудника, которые функция требует от того, кто её вызывает. */
  scopes?: string[];
  /** Коннекторы, в которые сотруднику нужно войти, и приложения, которым они принадлежат. */
  connectors?: { app_id: string; name: string; scopes: string[] }[];
  /** Работает от имени сотрудника, бот её не вызовет. Бывает и без `scopes`, когда нужен только вход в коннектор. */
  requires_user?: boolean;
}

export interface AppContract {
  id: string;
  functions: Record<string, ContractFunction>;
}

export type Contracts = Record<string, AppContract>;

/** Открытая функция из `GET /apps/{id}/contract`. Поля с подчёркиванием как в ответе API: сгенерированный тип в camelCase. */
export type LiveFunction = Omit<AppFunctionContract, 'connectors' | 'requiresUser' | 'requiresDirectUser'> & Pick<ContractFunction, 'connectors' | 'requires_user'> & { requires_direct_user?: boolean };
/**
 * Открытые функции приложения по id. Не у кого спросить: `undefined`, если Пачка не ответила, или ошибка, если нет входа. Тогда
 * подойдёт сохранённый контракт. Отказ Пачки функция бросает.
 */
export type LoadContract = (id: string, name: string) => Promise<LiveFunction[] | Error | undefined>;

/** Имя функции: `модуль.функция`. Только такие ключи чужого контракта попадают в код. */
export const FUNCTION_NAME = /^[A-Za-z][A-Za-z0-9_]*\.[A-Za-z][A-Za-z0-9_]*$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = <T>(o: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(o, key) ? o[key] : undefined);

/** Текст чужого приложения одной строкой: без управляющих символов терминала и знаков, меняющих направление письма. */
export const plainText = (text: unknown): string =>
  String(text ?? '')
    .replace(/[\s\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ')
    .trim();

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

function contractProblem(file: unknown): string | null {
  if (!isObject(file)) return 'не объект JSON';
  if (typeof file.id !== 'string') return 'нет id приложения';
  if (!isObject(file.functions)) return 'нет functions';
  for (const [fn, f] of Object.entries(file.functions)) {
    if (!FUNCTION_NAME.test(fn)) return 'имя функции это модуль.функция латиницей';
    if (!isObject(f) || typeof f.kind !== 'string' || !isObject(f.args)) return `у функции ${fn} нет kind или args`;
    if (!isObject(f.returns)) return `у функции ${fn} нет returns`;
    if (f.errors !== undefined && !isStrings(f.errors)) return `errors функции ${fn} это список кодов`;
    if (f.scopes !== undefined && !isStrings(f.scopes)) return `scopes функции ${fn} это список прав`;
    if (f.connectors !== undefined && !(Array.isArray(f.connectors) && f.connectors.every((c) => isObject(c) && typeof c.app_id === 'string' && typeof c.name === 'string' && isStrings(c.scopes)))) {
      return `connectors функции ${fn} это список коннекторов с app_id, name и scopes`;
    }
    if (f.requires_user !== undefined && typeof f.requires_user !== 'boolean') return `requires_user функции ${fn} это true или false`;
  }
  return null;
}

const OPEN_KINDS = new Set<string>(['query', 'mutation', 'action', 'job']);
const openFunctions = (live: LiveFunction[]) =>
  live.filter((f) => f.callers.api && !f.requires_direct_user && OPEN_KINDS.has(f.kind) && FUNCTION_NAME.test(f.fn)).sort((a, b) => (a.fn < b.fn ? -1 : 1));

const contractOf = (f: LiveFunction): ContractFunction => ({
  kind: f.kind,
  docs: plainText(f.docs),
  args: f.args ?? {},
  returns: f.returns ?? {},
  ...(f.errors?.length ? { errors: f.errors } : {}),
  ...(f.scopes?.length ? { scopes: f.scopes } : {}),
  ...(f.connectors?.length ? { connectors: f.connectors.map(({ app_id, name, scopes }) => ({ app_id, name, scopes: scopes ?? [] })) } : {}),
  ...(f.requires_user ? { requires_user: true } : {}),
});

/** Функция работает от имени сотрудника: боту она закрыта. */
const needsUser = (f: ContractFunction): boolean => Boolean(f.requires_user || f.scopes?.length || f.connectors?.length);

// Сначала собираем apps.ts с теми же import.meta.env, что и сервер. Типы нужны до первой проверки TypeScript.
export async function resolveContracts(dir: string, mode: string, define: Record<string, string>, load?: LoadContract, log?: (message: string) => void): Promise<Contracts> {
  const entry = join(dir, 'apps.ts');
  if (!existsSync(entry)) return {};
  const folder = join(dir, '_generated', 'contracts');
  mkdirSync(folder, { recursive: true });
  const tmp = mkdtempSync(join(folder, '.resolve-'));
  let bindings: Record<string, unknown>;
  try {
    bindings = await nodeBundle(dir, entry, join(tmp, 'bindings.mjs'), define);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const ids = new Set<string>();
  const entries = Object.entries(bindings).map(([key, ref]) => {
    const name = key.slice(0, -3);
    const id = handleOf(ref)?.id;
    if (!key.endsWith('App') || !APP_NAME.test(name) || id === undefined)
      throw new BuildError(`apps.ts: ${key} — ожидается export const metabaseApp = app({ id: "..." }), ${APP_NAME_HINT}`);
    if (!APP_ID.test(id)) throw new BuildError(`apps.ts: ${key} — нужен id из 12 строчных латинских букв и цифр`);
    if (ids.has(id)) throw new BuildError(`apps.ts: ${key} — приложение ${id} объявлено дважды`);
    ids.add(id);
    return { name, id };
  });
  return Object.fromEntries(await Promise.all(entries.map(async ({ name, id }) => {
    const file = join(folder, `${encodeURIComponent(mode)}-${id}.json`);
    const live = await load?.(id, name);
    let contract: AppContract;
    if (live === undefined || live instanceof Error) {
      try {
        contract = JSON.parse(readFileSync(file, 'utf8'));
        if (contractProblem(contract) || contract.id !== id) throw new Error();
      } catch {
        throw live ?? new BuildError(`apps.ts: ${name}App (${id}), режим ${mode} — нет контракта в кеше. Подключитесь к сети и выполните npx pachca-app check`);
      }
      log?.(`${name}App (${id}): контракт из кеша, с Пачкой не сверен`);
    } else {
      const functions = Object.fromEntries(openFunctions(live).map((f) => [f.fn, contractOf(f)]));
      contract = { id, functions };
      const problem = contractProblem(contract);
      if (problem) throw new BuildError(`apps.ts: ${name}App — ${problem}`);
      writeFileSync(file, JSON.stringify(contract));
    }
    return [name, contract] as const;
  })));
}

/** Имена функций привязок, которые объявили функции приложения и шаги заданий, по имени привязки. */
export function usedFunctions(functions: BuiltFunctions, side?: 'user' | 'bot'): Map<string, Set<string>> {
  const used = new Map<string, Set<string>>();
  for (const [name, f] of Object.entries(functions)) {
    for (const [app, sides] of handlersOf(name, f).flatMap((h) => Object.entries(h.apps ?? {}))) {
      const names = used.get(app) ?? new Set<string>();
      for (const s of ['user', 'bot'] as const) if (side === undefined || side === s) for (const fn of sides?.[s] ?? []) names.add(fn);
      used.set(app, names);
    }
  }
  return used;
}

/** `apps` в `app.json`: только привязки и функции, которые объявили функции приложения, id по режиму. */
export function builtApps(contracts: Contracts, functions: BuiltFunctions): BuiltApp['apps'] {
  const out: Record<string, BuiltOtherApp> = {};
  for (const [app, names] of [...usedFunctions(functions)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const contract = own(contracts, app);
    if (!contract) continue;
    out[app] = {
      id: contract.id,
      functions: Object.fromEntries(
        [...names].sort().flatMap((fn) => {
          const f = own(contract.functions, fn);
          if (!f) return [];
          return [[fn, { kind: f.kind, args: f.args, returns: f.returns, ...(f.scopes?.length ? { scopes: f.scopes } : {}) }]];
        }),
      ),
    };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Функции стороны `bot`, которым нужен сотрудник без прав Пачки, например его вход в коннектор: из `app.json` этого не видно. */
export function botCallProblems(contracts: Contracts, functions: BuiltFunctions): Problem[] {
  return Object.entries(functions)
    .flatMap(([name, f]) => handlersOf(name, f))
    .flatMap(({ at, apps }) =>
      Object.entries(apps ?? {}).flatMap(([app, sides]) =>
        [...new Set(sides.bot)].flatMap((fn): Problem[] => {
          const target = own(own(contracts, app)?.functions ?? {}, fn);
          if (!target || target.scopes?.length || !needsUser(target)) return [];
          return [{ place: { at, field: `apps.${app}.bot`, item: fn }, text: [`${at}: ${fn} работает от имени сотрудника, боту её не вызвать`] }];
        }),
      ),
    );
}

export function contractWarnings(contracts: Contracts, functions: BuiltFunctions): string[] {
  const used = usedFunctions(functions);
  return Object.keys(contracts).filter((name) => !used.has(name)).map((name) => `apps.ts: ${name}App не используется ни одной функцией`);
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

export function appEnvTypes(contracts: Contracts, env: Record<string, unknown>, source: string): string {
  // У Vite произвольный VITE_* имеет тип any, и по нему не понять, какое это приложение. Переменной, которой в этом режиме нет,
  // достаётся never: ветка с ней в этом режиме не выполняется.
  const ids = new Set<unknown>(Object.values(contracts).map((c) => c.id));
  const keys = new Set([...Object.keys(env).filter((key) => key.startsWith('VITE_') && ids.has(env[key])), ...(ids.size ? source.match(/\bVITE_\w+/g) ?? [] : [])]);
  const fields = [...keys].map((key) => `  readonly ${JSON.stringify(key)}: ${typeof env[key] === 'string' ? JSON.stringify(env[key]) : 'never'};\n`);
  return fields.length ? `interface ImportMetaEnv {\n${fields.join('')}}\n` : '';
}

/**
 * `_generated/apps.ts`: типы функций из контрактов по id приложения и сами контракты. По ним `metabaseApp.sales.byRegion` это
 * ссылка с описаниями аргументов и результата.
 */
export function contractTypes(contracts: Contracts): string {
  const list = Object.values(contracts);
  if (!list.length) return 'export {};\n';
  const types = list.map(({ id, functions }) => {
    const modules = new Map<string, string[]>();
    for (const [name, f] of Object.entries(functions)) {
      const [module = '', fn] = name.split('.');
      const docs = comment(f.docs);
      const type = `{ kind: ${JSON.stringify(f.kind)}; args: ${fieldTypes(f.args)}; returns: Validator<${tsType(f.returns)}, false>${f.errors?.length ? '; errors: ' + f.errors.map((code) => JSON.stringify(code)).join(' | ') : ''}${needsUser(f) ? '; needsUser: true' : ''} }`;
      modules.set(module, [...(modules.get(module) ?? []), `${docs ? `        /** ${docs} */\n` : ''}        ${JSON.stringify(fn)}: ${type};\n`]);
    }
    return `    ${JSON.stringify(id)}: {\n${[...modules].map(([module, fns]) => `      ${JSON.stringify(module)}: {\n${fns.join('')}      };\n`).join('')}    };\n`;
  });
  const shapes = Object.fromEntries(
    list.map(({ id, functions }) => [id, Object.fromEntries(Object.entries(functions).map(([fn, { kind, args, returns }]) => [fn, { kind, args, returns }]))]),
  );
  return `import { registerContracts } from "@pachca/app-sdk/runtime";
import type { Validator } from "@pachca/app-sdk/server";

declare module "@pachca/app-sdk/server" {
  interface AppContracts {
${types.join('')}  }
}

registerContracts(${JSON.stringify(shapes, null, 2)});
`;
}

/** Аргументы контракта как описания полей: `{ "month": Validator<string, false> }`. */
function fieldTypes(args: Schema): string {
  const required = new Set(Array.isArray(args.required) ? args.required : []);
  const fields = Object.entries(isObject(args.properties) ? args.properties : {}).map(([k, s]) => `${JSON.stringify(k)}: Validator<${tsType(s)}, ${!required.has(k)}>`);
  return fields.length ? `{ ${fields.join('; ')} }` : '{}';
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
 * `contract/apps.json`. У `job` сравнивается итог задания: его ждёт `ctx.job.call`.
 */
export function compatible(contract: ContractShape, live: ContractShape): string {
  if (callOf(contract.kind) !== callOf(live.kind)) return `вид был ${contract.kind}, стал ${live.kind}`;
  const args = fits(asSchema(contract.args), asSchema(live.args), 'args', false);
  if (args) return args;
  return fits(asSchema(live.returns), asSchema(contract.returns), 'returns', true);
}
