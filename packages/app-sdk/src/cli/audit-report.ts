// JSON команды `pachca-app audit`: кто запускает функции приложения, что они вызывают и к чему обращаются. Всё берётся из
// объявлений, разбора кода и ответов Пачки, отдельных объявлений для отчёта нет. О другом приложении здесь только открытый метод,
// его требования к сотруднику и доступ. Значений аргументов, секретов и состава аудиторий в отчёте не бывает.
import { handlersOf, isButton, isEntry, type BuiltApp, type BuiltFunction, type Handler } from '../app.js';
import type { Contracts } from '../build/apps.js';
import type { KnownLimits, LimitSource } from '../build/limits.js';
import type { Flow, Transition } from '../build/transitions.js';
import { isDirect } from '../events.js';
import { LIMIT_FIELDS, type Limits } from '../limits.js';
import type { OnlineCheck, OnlineReason } from './contracts.js';
import type { EntryMatch } from './report.js';

/** Растёт, когда поле исчезает или меняет смысл. Новые поля номер не меняют. */
export const AUDIT_VERSION = 1;

/** Кто выполняет работу: сотрудник, бот этого приложения или бот другого приложения. */
export type AuditActor = 'user' | 'bot' | 'other_bot';
type Side = 'user' | 'bot';

/** Права обработчика или цепочки. Пустые списки остаются: по ним видно, что права нет. */
export interface AuditRights {
  /** Таблицы из `db.read` и `db.write`, служебная `_scheduled` тоже. */
  read: string[];
  write: string[];
  files: 'read' | 'write' | null;
  hosts: string[];
  /** Права API Пачки: от имени сотрудника, от бота приложения и от подключённых ботов. */
  user: string[];
  bot: string[];
  bots: { name: string; scopes: string[] }[];
  /** Личные входы во внешние сервисы. `app: null` у своего коннектора, иначе id приложения, которому он принадлежит. */
  connectors: { app: string | null; name: string; scopes: string[] }[];
  /** Методы других приложений. */
  apps: { app: string; fn: string; as: Side }[];
  /** Чтение правил через `ctx.schedules.list` и задания, для которых создаются правила. */
  schedules: { list: boolean; user: string[]; bot: string[] };
}

/** Функция или шаг задания. */
export interface AuditNode {
  /** `reports.build` у функции, `reports.build/save` у шага. */
  id: string;
  fn: string;
  step: string | null;
  kind: string;
  type: 'action' | 'mutation' | null;
  docs: string;
  /** Запускают снаружи: экран, API, виджет, вебхук, событие или расписание из кода. */
  entry: boolean;
  /** Кто может выполнять функцию по всем путям от точек входа. Пусто: ни один путь сюда не ведёт. */
  actors: AuditActor[];
  direct: AuditRights;
  /**
   * Вместе с шагами, вызовами и личными расписаниями: их ведёт тот же исполнитель. Работы, которую бот начинает сам по расписанию,
   * здесь нет, у её задания свои права. У шага `null`: права считаются у задания целиком.
   */
  total: AuditRights | null;
}

export interface AuditEntry {
  node: string;
  owner: { id: string | null; name: string };
  sources: ('ui' | 'api' | 'widget' | 'webhook' | 'event' | 'cron')[];
  /** Условие события. */
  event: EntryMatch | null;
  crons: { key: string; name: string; cron: string | null; interval: number | null }[];
  /** Пусто: всем, кто видит приложение. У вебхука и расписания аудиторий не бывает. */
  audiences: string[];
  actors: AuditActor[];
}

/**
 * Связь двух обработчиков. `call` вызов, `button` кнопка виджета, `step` переход к шагу, `job` вложенное задание, `schedule`
 * правило для задания, `app` метод другого приложения.
 */
export interface AuditEdge {
  from: string;
  /** Узел или `приложение:модуль.функция`. `null`: из кода цель не видна. */
  to: string | null;
  kind: 'call' | 'button' | 'step' | 'job' | 'schedule' | 'app';
  /** От кого пойдёт работа. `null`: исполнитель прежний. */
  as: Side | null;
  /** Отдельный запуск со своим сроком, а не часть этого. */
  separate: boolean;
  /** `found` связь есть, `lost` переход создан и не возвращён, его не будет, `unknown` из кода не видно, случится ли он. */
  state: 'found' | 'lost' | 'unknown';
  /** Файл и строка перехода. */
  at: string | null;
}

export interface AuditPath {
  /** От начала пути к функции, которой нужно право. `by` и `as` описывают связь, по которой пришли к узлу. */
  steps: { node: string; by: AuditEdge['kind'] | null; as: Side | null }[];
  /** Первый узел уже показан в другом пути этого права: дальше путь тот же. Так записываются и циклы. */
  repeat: boolean;
}

export interface AuditReverse {
  kind: 'table' | 'files' | 'user' | 'bot' | 'linked_bot' | 'connector' | 'host' | 'app' | 'schedules' | 'job';
  /** Таблица, право, хост, метод или задание. */
  key: string;
  /** Кто обращается: `mode` это `read`, `write`, `user`, `bot`, `job` или право бота, `via` метод, которому нужно право сотрудника. */
  by: { node: string; mode: string | null; via: string | null }[];
  paths: AuditPath[];
}

/** Метод другого приложения. Что у него внутри, знает только его владелец. */
export interface AuditExternal {
  app: { id: string; name: string };
  fn: string;
  as: Side;
  scopes: string[];
  connectors: { app: string; name: string; scopes: string[] }[];
  /** `live` контракт получен от Пачки сейчас, `saved` взят из прошлой проверки. */
  contract: 'live' | 'saved';
  /** `open` и `closed` это доступ бота, `per_user` доступ сотрудника решается при вызове, `unchecked` сверить не вышло. */
  access: 'open' | 'closed' | 'per_user' | 'unchecked';
  by: string[];
}

export interface AuditLimit {
  key: keyof Limits;
  value: number;
  unit: 'bytes' | 'ms' | 'count';
  source: LimitSource;
  /** Функции, к которым он относится. Пусто: ни к одной. */
  applies: string[];
}

export interface Audit {
  version: typeof AUDIT_VERSION;
  createdAt: string;
  sdk: string;
  protocol: number;
  app: { id: string | null; name: string; mode: string; browser: string[]; device: string[]; audiences: { key: string; name: string; docs: string }[] };
  check: {
    /** Ошибок нет. Проверка при этом может быть неполной, см. `status`. */
    ok: boolean;
    status: OnlineCheck['status'];
    reasons: OnlineReason[];
    problems: string[];
    warnings: string[];
    /** Места, где время или аргументы вычисляет код: их проверит платформа. */
    dynamic: string[];
    /** Обработчики, переходы которых видны не полностью. */
    unknown: { node: string; at: string | null; reason: 'target' | 'return' | 'helper' | 'declaration' }[];
    /** `connected: null`, если подключение не сверено. */
    bots: { name: string; scopes: string[]; connected: boolean | null; missing: string[]; by: string[] }[];
  };
  entries: AuditEntry[];
  nodes: AuditNode[];
  edges: AuditEdge[];
  reverse: AuditReverse[];
  external: AuditExternal[];
  limits: { /** Когда их отдала Пачка. `null`: числа по умолчанию из SDK. */ receivedAt: string | null; /** Получены этой проверкой. */ fresh: boolean; items: AuditLimit[] };
}

export interface AuditInput {
  app: { id: string | null; name: string; mode: string };
  at: Date;
  sdk: string;
  protocol: number;
  built: BuiltApp;
  contracts: Contracts;
  flows: ReadonlyMap<string, Flow>;
  hidden: ReadonlyMap<string, string>;
  limits: KnownLimits;
  problems: readonly string[];
  warnings: readonly string[];
  dynamic: readonly string[];
  online: OnlineCheck;
}

const SIDES = ['user', 'bot'] as const;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort();
const byKey = <T>(list: Iterable<T>, key: (x: T) => string) => [...new Map([...list].map((x) => [key(x), x])).entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, x]) => x);
const nodeId = (fn: string, step: string | null) => (step === null ? fn : `${fn}/${step}`);

/** Обработчик с адресом узла. */
interface Own extends Handler {
  id: string;
  fn: string;
  step: string | null;
}

type Owned = ReadonlyMap<string, readonly Own[]>;

export function buildAudit(input: AuditInput): Audit {
  const { built, contracts, online } = input;
  const functions = Object.entries(built.functions).sort(([a], [b]) => (a < b ? -1 : 1));
  const owned = new Map(functions.map(([fn, f]) => [fn, handlersOf(fn, f).map((h, i): Own => {
    const step = i ? Object.keys(f.steps!)[i - 1]! : null;
    return { ...h, id: nodeId(fn, step), fn, step };
  })]));
  const connectorOf = new Map<string, AuditRights['connectors'][number]>(Object.entries(built.connectors ?? {}).flatMap(([name, c]) => c.hosts.map((host) => [host, { app: null, name, scopes: [...(c.scopes ?? [])] }])));
  const contractOf = (app: string, fn: string) => contracts[app]?.functions[fn];
  const cronsOf = (fn: string) =>
    Object.entries(built.crons ?? {}).filter(([, c]) => c.handler === fn).map(([key, c]) => ({ key, name: c.name, cron: c.cron ?? null, interval: c.interval ?? null }));

  const { edges, unknown } = links(owned, built.functions, contracts, input.flows, input.hidden);

  /** Права обработчиков вместе с тем, что требуют методы других приложений от имени сотрудника. */
  const rightsOf = (handlers: readonly Own[]): AuditRights => {
    const calls = handlers.flatMap((h) => appCalls(h));
    const needs = calls.flatMap(({ app, fn, as }) => (as === 'user' ? [contractOf(app, fn)] : []));
    const files = new Set(handlers.map((h) => h.files));
    const linked = handlers.flatMap((h) => Object.entries(h.pachca?.as ?? {}));
    return {
      read: sorted(handlers.flatMap((h) => h.db?.read ?? [])),
      write: sorted(handlers.flatMap((h) => h.db?.write ?? [])),
      files: files.has('write') ? 'write' : files.has('read') ? 'read' : null,
      hosts: sorted(handlers.flatMap((h) => h.fetch ?? [])),
      user: sorted([...handlers.flatMap((h) => h.pachca?.user ?? []), ...needs.flatMap((f) => f?.scopes ?? [])]),
      bot: sorted(handlers.flatMap((h) => h.pachca?.bot ?? [])),
      bots: sorted(linked.map(([name]) => name)).map((name) => ({ name, scopes: sorted(linked.flatMap(([n, scopes]) => (n === name ? scopes : []))) })),
      connectors: byKey(
        [...handlers.flatMap((h) => (h.fetch ?? []).flatMap((host) => connectorOf.get(host) ?? [])), ...needs.flatMap((f) => (f?.connectors ?? []).map(({ app_id, name, scopes }) => ({ app: app_id, name, scopes })))],
        (c) => `${c.app ?? ''} ${c.name}`,
      ),
      apps: byKey(calls, ({ app, fn, as }) => `${app}:${fn}:${as}`),
      schedules: {
        list: handlers.some((h) => h.schedules?.list),
        user: sorted(handlers.flatMap((h) => h.schedules?.user ?? [])),
        bot: sorted(handlers.flatMap((h) => h.schedules?.bot ?? [])),
      },
    };
  };
  const outbound = grouped(edges, (e) => fnOf(e.from));
  /** Функции, работу которых ведёт тот же исполнитель: вызовы, вложенные задания и личные расписания. */
  const chain = (start: string) => {
    const seen = new Set([start]);
    for (const fn of seen)
      for (const e of outbound.get(fn) ?? []) if (e.to !== null && (e.kind === 'call' || e.kind === 'job' || (e.kind === 'schedule' && e.as === 'user')) && owned.has(e.to)) seen.add(e.to);
    return [...seen].flatMap((fn) => owned.get(fn)!);
  };
  const totals = new Map(functions.map(([fn]) => [fn, rightsOf(chain(fn))]));
  const personal = (r: AuditRights) => !!(r.user.length || r.connectors.length || r.schedules.user.length || r.apps.some((x) => x.as === 'user'));

  const entries = functions.flatMap(([fn, f]): AuditEntry[] => {
    const crons = cronsOf(fn);
    if (!isEntry(f) && !crons.length) return [];
    const sources = sourcesOf(f, crons.length > 0);
    return [{
      node: fn, owner: { id: input.app.id, name: input.app.name }, sources, event: f.match ? { ...f.match, addressing: f.match.addressing && [...f.match.addressing] } as EntryMatch : null, crons,
      audiences: [...(f.audiences ?? [])],
      actors: startersOf(f, sources, personal(totals.get(fn)!)),
    }];
  });
  const starts = new Set(entries.map((e) => e.node));
  const actors = actorsOf(entries, edges);
  const nodes = [...owned.values()].flat().map((h): AuditNode => ({
    id: h.id, fn: h.fn, step: h.step, kind: h.kind, type: h.type === 'action' || h.type === 'mutation' ? h.type : null, docs: h.docs ?? '',
    entry: h.step === null && starts.has(h.fn),
    actors: actors.get(h.fn) ?? [],
    direct: rightsOf([h]),
    total: h.step === null ? totals.get(h.fn)! : null,
  }));

  return {
    version: AUDIT_VERSION, createdAt: input.at.toISOString(), sdk: input.sdk, protocol: input.protocol,
    app: {
      ...input.app, browser: [...(built.browser ?? [])], device: [...(built.device ?? [])],
      audiences: Object.entries(built.audiences ?? {}).map(([key, a]) => ({ key, name: a.name ?? key, docs: a.docs ?? '' })),
    },
    check: {
      ok: !input.problems.length && !online.problems.length,
      status: online.status, reasons: online.reasons,
      // Команды, которые открывают доступ, сюда не входят: в них состав чужих аудиторий
      problems: [...input.problems, ...online.problems.map((p) => p.text)],
      warnings: [...input.warnings], dynamic: [...input.dynamic], unknown,
      bots: Object.entries(built.bots ?? {}).map(([name, { scopes }]) => {
        const link = online.bots?.find((b) => b.name === name);
        return { name, scopes: [...scopes], connected: link?.connected ?? null, missing: link?.missing ?? [], by: nodes.filter((n) => n.direct.bots.some((b) => b.name === name)).map((n) => n.id) };
      }),
    },
    entries, nodes, edges,
    reverse: reverseOf([...owned.values()].flat(), connectorOf, edges, starts, contracts),
    external: externalOf(nodes, contracts, online),
    limits: {
      receivedAt: input.limits.receivedAt ?? null, fresh: online.freshLimits,
      items: LIMIT_FIELDS.map((key) => ({ key, value: input.limits.values[key], unit: key.endsWith('_bytes') ? 'bytes' : key.endsWith('_ms') ? 'ms' : 'count', source: input.limits.source[key], applies: functions.flatMap(([fn, f]) => (APPLIES[key](f, owned.get(fn)!) ? [fn] : [])) })),
    },
  };
}

const appCalls = (h: Handler) => Object.entries(h.apps ?? {}).flatMap(([app, sides]) => SIDES.flatMap((as) => (sides[as] ?? []).map((fn) => ({ app, fn, as }))));
const fnOf = (node: string) => node.split('/')[0]!;
const externalId = (app: string, fn: string) => `${app}:${fn}`;

function grouped<T>(list: readonly T[], key: (x: T) => string | null): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    if (k !== null) out.set(k, [...(out.get(k) ?? []), x]);
  }
  return out;
}

const isJob = (functions: BuiltApp['functions'], fn: string) => functions[fn]?.kind === 'job';
const STATE: Record<Transition['use'], AuditEdge['state']> = { returned: 'found', field: 'found', lost: 'lost', unknown: 'unknown' };

/** Связи из объявлений и переходы заданий из кода. Чего из кода не видно, перечислено отдельно. */
function links(owned: Owned, functions: BuiltApp['functions'], contracts: Contracts, flows: ReadonlyMap<string, Flow>, hidden: ReadonlyMap<string, string>) {
  const edges: AuditEdge[] = [];
  const unknown: Audit['check']['unknown'] = [];
  for (const h of [...owned.values()].flat()) {
    const job = h.kind === 'job';
    const steps = Object.keys(functions[h.fn]!.steps ?? {});
    const flow = flows.get(h.at);
    const found = flow?.transitions ?? [];
    const add = (to: string | null, kind: AuditEdge['kind'], over: Partial<AuditEdge> = {}) => void edges.push({ from: h.id, to, kind, as: null, separate: false, state: 'found', at: null, ...over });
    /** Переходы `ctx.job.call` к этой цели. Их нет, а обработчик виден не весь: вызов может быть там. */
    const waits = (target: string, to: string, kind: 'job' | 'app', as: Side | null) => {
      const own = found.filter((t) => t.kind === 'call' && t.to === target);
      for (const t of own) add(to, kind, { as, state: STATE[t.use], at: t.at });
      if (!own.length) add(to, kind, { as, state: 'unknown' });
    };
    for (const to of h.calls ?? []) {
      if (isButton(functions[h.fn]!, functions[to])) add(to, 'button', { separate: true });
      else if (job && isJob(functions, to)) waits(to, to, 'job', null);
      else add(to, 'call');
    }
    for (const as of SIDES) for (const to of h.schedules?.[as] ?? []) add(to, 'schedule', { as, separate: true });
    for (const t of found) {
      if (t.kind === 'next') add(t.to === null ? null : nodeId(h.fn, t.to), 'step', { state: t.to === null ? 'unknown' : STATE[t.use], at: t.at });
      else if (t.to === null) add(null, 'job', { state: 'unknown', at: t.at });
      if (t.to === null || t.use === 'unknown') unknown.push({ node: h.id, at: t.at, reason: t.to === null ? 'target' : 'return' });
    }
    for (const { app, fn, as } of appCalls(h)) {
      const starts = contracts[app]?.functions[fn]?.kind === 'job';
      if (job && starts) waits(`${app}.${fn}`, externalId(app, fn), 'app', as);
      else add(externalId(app, fn), 'app', { as, separate: starts });
    }
    if (job && !flow) unknown.push({ node: h.id, at: null, reason: 'declaration' });
    else if (job && hidden.has(h.at) && (steps.length || h.calls?.length)) unknown.push({ node: h.id, at: hidden.get(h.at)!, reason: 'helper' });
  }
  return { edges, unknown };
}

function sourcesOf(f: BuiltFunction, cron: boolean): AuditEntry['sources'] {
  const own = ({ webhook: 'webhook', pachcaEvent: 'event', widget: 'widget' } as const)[f.kind as 'webhook'];
  return [...(own ? [own] : []), ...(f.callers?.ui ? ['ui' as const] : []), ...(f.callers?.api ? ['api' as const] : []), ...(cron ? ['cron' as const] : [])];
}

const ACTORS: readonly AuditActor[] = ['user', 'bot', 'other_bot'];

/** Кто запускает точку входа. Боту другого приложения закрыто всё, что работает с правами сотрудника. */
function startersOf(f: BuiltFunction, sources: AuditEntry['sources'], personal: boolean): AuditActor[] {
  const who = new Set(sources.map((s): AuditActor => (s === 'webhook' || s === 'cron' || (s === 'event' && !isDirect(f.match)) ? 'bot' : 'user')));
  if (sources.includes('api') && !personal) who.add('other_bot');
  return ACTORS.filter((a) => who.has(a));
}

/** Возможные исполнители функций: от точек входа по связям. Расписание меняет исполнителя на того, от кого создано правило. */
function actorsOf(entries: readonly AuditEntry[], edges: readonly AuditEdge[]): Map<string, AuditActor[]> {
  const known = new Map<string, Set<AuditActor>>();
  const outbound = grouped(edges, (e) => fnOf(e.from));
  const queue = entries.flatMap((e) => e.actors.map((actor) => [e.node, actor] as const));
  for (const [fn, actor] of queue) {
    const seen = known.get(fn) ?? known.set(fn, new Set()).get(fn)!;
    if (seen.has(actor)) continue;
    seen.add(actor);
    for (const e of outbound.get(fn) ?? []) {
      if (e.to === null || e.kind === 'app' || e.kind === 'step' || (e.as === 'user' && actor !== 'user')) continue;
      queue.push([e.to, e.as ?? actor]);
    }
  }
  return new Map([...known].map(([fn, who]) => [fn, ACTORS.filter((a) => who.has(a))]));
}

type Request = Pick<AuditReverse, 'kind' | 'key'> & AuditReverse['by'][number];

/** Что просит обработчик сам и через методы других приложений. */
function requestsOf(h: Own, connectorOf: ReadonlyMap<string, { name: string }>, contracts: Contracts): Request[] {
  const ask = (kind: AuditReverse['kind'], keys: Iterable<string> | undefined, mode: string | null = null, via: string | null = null) => [...new Set(keys)].map((key): Request => ({ kind, key, node: h.id, mode, via }));
  return [
    ...ask('table', h.db?.read, 'read'), ...ask('table', h.db?.write, 'write'),
    ...ask('files', h.files === undefined ? [] : [h.files]),
    ...ask('user', h.pachca?.user), ...ask('bot', h.pachca?.bot),
    ...Object.entries(h.pachca?.as ?? {}).flatMap(([name, scopes]) => scopes.map((scope): Request => ({ kind: 'linked_bot', key: name, node: h.id, mode: scope, via: null }))),
    ...ask('host', h.fetch), ...ask('connector', (h.fetch ?? []).flatMap((host) => connectorOf.get(host)?.name ?? [])),
    ...ask('schedules', h.schedules?.list ? ['list'] : []),
    ...appCalls(h).flatMap(({ app, fn, as }) => {
      const method = externalId(app, fn);
      const needs = as === 'user' ? contracts[app]?.functions[fn] : undefined;
      return [...ask('app', [method], as), ...ask('user', needs?.scopes, null, method), ...ask('connector', needs?.connectors?.map((c) => externalId(c.app_id, c.name)), null, method)];
    }),
  ];
}

/** Обратный поиск: от права, таблицы, бота или задания к функциям и путям от точек входа. */
function reverseOf(handlers: readonly Own[], connectorOf: ReadonlyMap<string, { name: string }>, edges: readonly AuditEdge[], starts: ReadonlySet<string>, contracts: Contracts): AuditReverse[] {
  const requests = [
    ...handlers.flatMap((h) => requestsOf(h, connectorOf, contracts)),
    ...edges.flatMap((e): Request[] => (e.to !== null && (e.kind === 'schedule' || e.kind === 'job') ? [{ kind: 'job', key: e.to, node: e.from, mode: e.as ?? 'job', via: null }] : [])),
  ];
  const inbound = grouped(edges.filter((e) => e.state !== 'lost'), (e) => e.to);
  // Перехода к шагу в коде не видно, а права у него всё равно есть: путь идёт от самого задания
  for (const h of handlers) if (h.step !== null && !inbound.has(h.id)) inbound.set(h.id, [{ from: h.fn, to: h.id, kind: 'step', as: null, separate: false, state: 'unknown', at: null }]);
  return byGroup(requests).map(({ kind, key, list }) => {
    const seen = new Set<string>();
    const by = byKey(list.map(({ node, mode, via }) => ({ node, mode, via })), (x) => `${x.node} ${x.mode ?? ''} ${x.via ?? ''}`);
    const tails = byKey(by, (x) => `${x.node} ${x.via ?? ''}`);
    return { kind, key, by, paths: tails.flatMap(({ node, via }) => pathsTo(node, via === null ? [] : [{ node: via, by: 'app', as: 'user' }], inbound, starts, seen)) };
  });
}

function byGroup(requests: readonly Request[]) {
  const order: readonly AuditReverse['kind'][] = ['table', 'files', 'user', 'connector', 'bot', 'linked_bot', 'host', 'app', 'job', 'schedules'];
  return order.flatMap((kind) => [...grouped(requests.filter((r) => r.kind === kind), (r) => r.key)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, list]) => ({ kind, key, list })));
}

/** Пути к узлу от точек входа. Каждый узел раскрывается один раз на право: дальше ссылка на него, поэтому циклы не страшны. */
function pathsTo(node: string, tail: AuditPath['steps'], inbound: ReadonlyMap<string, readonly AuditEdge[]>, starts: ReadonlySet<string>, seen: Set<string>): AuditPath[] {
  const first = (id: string) => ({ node: id, by: null, as: null });
  if (seen.has(node)) return [{ steps: [first(node), ...tail], repeat: true }];
  seen.add(node);
  const own = starts.has(node) ? [{ steps: [first(node), ...tail], repeat: false }] : [];
  return [...own, ...(inbound.get(node) ?? []).flatMap((e) => pathsTo(e.from, [{ node, by: e.kind, as: e.as }, ...tail], inbound, starts, seen))];
}

function externalOf(nodes: readonly AuditNode[], contracts: Contracts, online: OnlineCheck): AuditExternal[] {
  const calls = nodes.flatMap((n) => n.direct.apps.map((x) => ({ ...x, node: n.id })));
  return [...grouped(calls, ({ app, fn, as }) => `${app}:${fn}:${as}`)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, list]) => {
    const { app, fn, as } = list[0]!;
    const f = contracts[app]?.functions[fn];
    const live = online.live.includes(app);
    return {
      app: { id: contracts[app]?.id ?? '', name: app }, fn, as,
      scopes: [...(f?.scopes ?? [])],
      connectors: (f?.connectors ?? []).map(({ app_id, name, scopes }) => ({ app: app_id, name, scopes })),
      contract: live ? 'live' : 'saved',
      access: as === 'user' ? 'per_user' : !live || !online.closed ? 'unchecked' : online.closed[app]?.includes(fn) ? 'closed' : 'open',
      by: list.map((x) => x.node),
    };
  });
}

/** К каким функциям относится лимит. */
const usesFetch = (_: BuiltFunction, handlers: readonly Own[]) => handlers.some((h) => h.fetch?.length);
const APPLIES: Record<keyof Limits, (f: BuiltFunction, handlers: readonly Own[]) => unknown> = {
  args_bytes: (f, handlers) => f.kind === 'job' || f.callers?.api || handlers.some((h) => h.apps),
  result_bytes: (f) => f.kind !== 'webhook' && f.kind !== 'pachcaEvent',
  fetch_request_bytes: usesFetch,
  fetch_response_bytes: usesFetch,
  call_timeout_ms: (f) => f.kind !== 'job',
  job_timeout_ms: (f) => f.kind === 'job',
  jobs_per_app: (f) => f.kind === 'job',
  job_calls: (f) => f.kind === 'job',
  job_depth: (f) => f.kind === 'job',
};
