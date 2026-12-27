import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import limits from '@pachca/app-sdk/contract/limits.json' with { type: 'json' };

export const TOKEN = 'good-token';

type FakeApp = {
  id: string;
  name: string;
  icon: string | null;
  listed: boolean;
  version: number;
  consented?: string;
  /** Точки входа подтверждённой версии: от них считается дифф предпросмотра и отказа consent_required. */
  entries?: Entry[];
  files: Record<string, string>;
  /** Секреты, которые объявляет текущая версия. */
  declared: string[];
  secrets: Set<string>;
  bot_id?: number;
  /** Функции, аудитория по умолчанию и аудитории приложения, которое вызывают другие. `down`: платформа не отвечает. */
  functions?: object[] | 'down' | 'unreachable';
  access?: { rules: object[] | null };
  audiences?: object[];
  /** Подключённые боты и расписания, как их отдаёт Пачка. */
  bots?: object[];
  schedules?: object[];
};

type Rights = Record<string, string[]>;
type Entry = { fn: string; kind: string; match?: object; rights: Rights };

const INTERNAL = new Set(['query', 'mutation', 'job']);
const RIGHTS = ['callers', 'audiences', 'read', 'write', 'files', 'bot', 'user', 'apps', 'fetch'] as const;

/** Точки входа как у платформы, упрощённо: открытые функции с их собственными объявлениями, без цепочек. */
const entriesOf = (functions: Record<string, Record<string, unknown>>): Entry[] =>
  Object.entries(functions).filter(([, f]) => f.callers || !INTERNAL.has(String(f.kind))).sort(([a], [b]) => a.localeCompare(b)).map(([fn, f]) => {
    const db = (f.db ?? {}) as { read?: string[]; write?: string[] };
    const pachca = (f.pachca ?? {}) as { bot?: string[]; user?: string[] };
    const callers = f.kind === 'webhook' ? ['webhook'] : f.kind === 'pachcaEvent' ? [`event:${(f.match as { event: string }).event}`]
      : Object.entries((f.callers ?? {}) as Record<string, boolean>).filter(([, on]) => on).map(([k]) => k);
    const apps = Object.entries((f.apps ?? {}) as Record<string, Record<string, string[]>>).flatMap(([app, sides]) =>
      Object.entries(sides).flatMap(([side, fns]) => fns.map((fn) => `${app}:${side}:${fn}`)));
    const all: Rights = { callers, audiences: (f.audiences as string[]) ?? [], read: db.read ?? [], write: db.write ?? [],
      files: f.files ? [String(f.files)] : [], bot: pachca.bot ?? [], user: pachca.user ?? [], apps, fetch: (f.fetch as string[]) ?? [] };
    const match = f.match ? { match: f.match as object } : {};
    return { fn, kind: String(f.kind), ...match, rights: Object.fromEntries(RIGHTS.filter((k) => all[k]!.length).map((k) => [k, all[k]!])) };
  });

/** Секреты версии как у платформы: ключи подключений, адрес прокси и секреты подписи вебхуков. */
const secretsOf = (app: { connections?: unknown; functions?: Record<string, Record<string, unknown>> }): string[] => {
  const connections = Object.values((app.connections ?? {}) as Record<string, { secret?: string; proxy?: string; headers?: { secret: string }[] }>);
  const signatures = Object.values(app.functions ?? {}).map((f) => (f.webhook as { signature?: { secret?: string } } | undefined)?.signature?.secret);
  return [...connections.flatMap((c) => [c.secret, c.proxy, ...(c.headers ?? []).map((h) => h.secret)]), ...signatures].filter((s) => s !== undefined);
};

const minus = (a: Rights, b: Rights): Rights | undefined => {
  const out = Object.fromEntries(RIGHTS.map((k) => [k, (a[k] ?? []).filter((x) => !(b[k] ?? []).includes(x))]).filter(([, v]) => v!.length));
  return Object.keys(out).length ? out : undefined;
};

const diffOf = (live: Entry[], next: Entry[]) => {
  const was = new Map(live.map((e) => [e.fn, e.rights]));
  const out: { fn: string; status: string; added?: Rights; removed?: Rights }[] = [];
  for (const e of next) {
    const prev = was.get(e.fn);
    if (!prev) {
      out.push({ fn: e.fn, status: 'added', added: e.rights });
      continue;
    }
    const added = minus(e.rights, prev);
    const removed = minus(prev, e.rights);
    if (added || removed) out.push({ fn: e.fn, status: 'changed', ...(added && { added }), ...(removed && { removed }) });
  }
  for (const e of live) if (!next.some((n) => n.fn === e.fn)) out.push({ fn: e.fn, status: 'removed', removed: e.rights });
  return out;
};

type Request = { method: string; path: string; body: Record<string, unknown> | undefined };

export interface FakeApi {
  url: string;
  apps: Map<string, FakeApp>;
  requests: Request[];
  logs: { time: string; kind: string; text: string; allowed: boolean; reason?: string; actor?: string; actor_name?: string; via?: string; via_name?: string; initiator?: string; initiator_name?: string }[];
  sdk?: string;
  lose?: boolean;
  /** Чем плох ответ на предпросмотр: `lost` не пришёл, `ignored` это ответ без признака предпросмотра, `brief` без точек входа. */
  preview?: 'lost' | 'ignored' | 'brief';
  migrations?: string[];
  /** Что версия меняет в очереди и у других приложений. */
  impact?: { queue: object[]; affected: object[] };
  refusal?: { status: number; code: string; message: string; payload: unknown };
  /** Что делает POST /apps: `lost` создаёт и теряет ответ, `unreachable` теряет запрос, `invalid`, `denied`, `broken` (сбой внутри Пачки) и `unset` (платформа не настроена) отказывают. */
  create?: 'lost' | 'unreachable' | 'invalid' | 'denied' | 'broken' | 'unset';
  /** Чем отвечает GET /apps/{id}, если приложение создал другой вход. */
  hidden?: { status: number; code: string; message: string };
  /** Лимиты, которые заданы пространству, остальные как у платформы. `unreachable`: ответа нет. */
  limits?: Partial<typeof limits.defaults> | 'unreachable';
  /** Отказ 403 методу исходников. */
  denied?: { code: string; message: string };
  close(): Promise<void>;
}

const send = (res: ServerResponse, status: number, body?: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};
const refuse = (res: ServerResponse, status: number, code: string, message: string, payload: unknown = null) =>
  send(res, status, { errors: [{ key: 'system', value: null, code, message, payload }] });

const read = (req: IncomingMessage) =>
  new Promise<string>((done) => {
    let s = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => (s += c));
    req.on('end', () => done(s));
  });

/** Права версии: подключения, аудитории и хосты из app.json и объявления функций без описаний, аргументов и результата. */
const permissions = (app: Record<string, unknown> & { functions?: Record<string, Record<string, unknown>> }) => {
  const { protocol: _p, sdk: _s, functions = {}, ...rest } = app;
  const declared = Object.fromEntries(Object.entries(functions).map(([n, f]) => {
    const { docs: _d, args: _a, returns: _r, ...decl } = f;
    return [n, decl];
  }));
  return JSON.stringify({ ...rest, functions: declared });
};
const hashOf = (perms: string) => `h${[...perms].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(16)}`;

export async function fakeApi(): Promise<FakeApi> {
  const apps = new Map<string, FakeApp>();
  const requests: Request[] = [];
  const logs: FakeApi['logs'] = [];
  let next = 1;
  const api = {} as FakeApi;
  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://x');
    const raw = await read(req);
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined;
    const path = url.pathname.replace(/^\/api\/shared\/v1/, '');
    requests.push({ method: req.method!, path: `${path}${url.search}`, body });
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { error: 'invalid_token', error_description: 'Токен не найден' });
    const m = path.match(/^\/apps(?:\/([^/]+))?(?:\/([a-z]+))?(?:\/([^/]+))?$/);
    if (!m) return send(res, 404, { errors: [] });
    const [, id, sub, name] = m;
    if (!id) {
      if (req.method === 'GET') return send(res, 200, { data: [...apps.values()].map(({ files: _f, declared: _d, secrets: _s, functions: _n, access: _a, audiences: _u, bots: _b, schedules: _r, ...a }) => a) });
      const mode = api.create;
      api.create = undefined;
      if (mode === 'denied') return send(res, 401, { error: 'invalid_token', error_description: 'Токен отозван' });
      if (mode === 'broken') return refuse(res, 400, 'invalid', 'Deadlock found');
      if (mode === 'unset') return refuse(res, 503, 'service_unavailable', 'Платформа приложений не настроена');
      const own = body!.id === undefined ? undefined : String(body!.id);
      if (own !== undefined && !/^[0-9a-z]{12}$/.test(own)) return refuse(res, 400, 'invalid', 'App имеет неверное значение');
      if (own !== undefined && apps.has(own)) return refuse(res, 400, 'taken', 'App уже существует');
      if (mode === 'invalid') return refuse(res, 400, 'too_long', 'Название слишком большой длины');
      if (mode === 'unreachable') return refuse(res, 502, 'service_unavailable', 'Платформа приложений недоступна');
      const app: FakeApp = { id: own ?? `app${String(next++).padStart(9, '0')}`, name: String(body!.name), icon: null, listed: false, version: 0, bot_id: 1998, files: {}, declared: [], secrets: new Set() };
      apps.set(app.id, app);
      if (mode === 'lost') return refuse(res, 502, 'service_unavailable', 'Платформа приложений недоступна');
      return send(res, 201, { data: { id: app.id, name: app.name, icon: null, listed: false, version: 0 } });
    }
    const app = apps.get(id);
    if (!app) return refuse(res, 404, 'not_found', 'Не найдено');
    const view = () => ({ id: app.id, name: app.name, icon: app.icon, listed: app.listed, version: app.version, bot_id: app.bot_id ?? null });
    if (!sub) {
      if (req.method === 'GET') {
        if (api.hidden) return refuse(res, api.hidden.status, api.hidden.code, api.hidden.message);
        return send(res, 200, { data: view() });
      }
      if (req.method === 'PUT') {
        Object.assign(app, Object.fromEntries(Object.entries(body!).filter(([k]) => ['name', 'icon', 'listed'].includes(k))));
        return send(res, 200, { data: view() });
      }
      apps.delete(id);
      return send(res, 204);
    }
    if (sub === 'versions') {
      const b = body as {
        app: Record<string, unknown> & { functions?: Record<string, Record<string, unknown>> };
        base_version: number; approve?: string; force?: boolean; preview?: true; source?: Record<string, string>;
      };
      if (b.base_version !== app.version && !b.force) return refuse(res, 409, 'version_conflict', 'Версия не та', { version: app.version });
      if (api.sdk && b.app.sdk !== api.sdk) {
        return refuse(res, 409, 'sdk_outdated', `Приложение собрано на @pachca/app-sdk ${String(b.app.sdk)}, платформа принимает версии не ниже ${api.sdk}. ` +
          'Обновите SDK в папке приложения (npm i @pachca/app-sdk@latest @pachca/app-react@latest), пересоберите и загрузите заново: npx pachca-app ship');
      }
      if (api.refusal && !(b.preview && api.refusal.code === 'consent_required')) return refuse(res, api.refusal.status, api.refusal.code, api.refusal.message, api.refusal.payload);
      const perms = permissions(b.app);
      const items = [{ kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create', new: app.version > 0 && app.consented !== perms }];
      const entries = entriesOf(b.app.functions ?? {});
      const migrations = app.version === 0 ? ['Таблица _scheduled создана', 'Индекс _scheduled.by_state создан', 'Таблица tasks создана'] : api.migrations ?? [];
      const impact = api.impact ?? { queue: [], affected: [] };
      const asks = app.consented !== perms;
      const hash = hashOf(perms);
      const diff = diffOf(app.entries ?? [], entries);
      if (b.preview) {
        if (api.preview === 'lost') return refuse(res, 502, 'service_unavailable', 'Платформа приложений недоступна');
        return send(res, 200, { data: {
          ...(api.preview !== 'ignored' && { preview: true }), version: app.version + 1, hash, items, ...(api.preview !== 'brief' && { entries, diff }), migrations,
          ...(asks && { approve: hash }), warnings: [], ...impact,
        } });
      }
      if (asks && b.approve !== hash) return refuse(res, 409, 'consent_required', 'Права изменились', { hash, items, entries, diff, migrations, ...impact });
      app.consented = perms;
      app.entries = entries;
      app.version++;
      app.files = b.source ?? {};
      app.declared = secretsOf(b.app);
      if (api.lose) {
        api.lose = false;
        return refuse(res, 502, 'service_unavailable', 'Платформа приложений не ответила. Повторите загрузку той же сборкой (npx pachca-app ship): ' +
          'если версия уже загружена, платформа вернёт её и права приложения обновятся');
      }
      return send(res, 200, { data: { version: app.version, hash, items, migrations, warnings: [], ...impact } });
    }
    if (sub === 'source' && api.denied) return refuse(res, 403, api.denied.code, api.denied.message);
    if (sub === 'source') return app.version ? send(res, 200, { data: { version: app.version, files: app.files } }) : refuse(res, 404, 'not_found', 'Версий нет');
    if (sub === 'contract') {
      if (app.functions === 'unreachable') return refuse(res, 502, 'service_unavailable', 'Нет связи с Пачкой');
      if (app.functions === 'down') return refuse(res, 503, 'service_unavailable', 'Платформа приложений недоступна');
      return app.version ? send(res, 200, { data: app.functions ?? [] }) : refuse(res, 404, 'not_found', 'Версий нет');
    }
    if (sub === 'limits') {
      if (api.limits === 'unreachable') return refuse(res, 502, 'service_unavailable', 'Нет связи с Пачкой');
      const own = api.limits ?? {};
      const source = Object.fromEntries(limits.fields.map((f) => [f, f in own ? 'company' : 'default']));
      return send(res, 200, { data: { ...limits.defaults, ...own, source } });
    }
    if (sub === 'access') return send(res, 200, { data: app.access ?? { rules: [] } });
    if (sub === 'audiences') return send(res, 200, { data: app.audiences ?? [] });
    if (sub === 'bots') return send(res, 200, { data: app.bots ?? [] });
    if (sub === 'schedules') return send(res, 200, { data: app.schedules ?? [] });
    if (sub === 'logs') return send(res, 200, { data: logs.slice(0, Number(url.searchParams.get('n') ?? 50)) });
    if (sub === 'secrets') {
      if (req.method === 'GET') {
        const names = [...new Set([...app.declared, ...app.secrets])].sort();
        return send(res, 200, { data: names.map((name) => ({ name, declared: app.declared.includes(name), set: app.secrets.has(name) })) });
      }
      if (req.method === 'PUT') app.secrets.add(name!);
      else app.secrets.delete(name!);
      return send(res, 204);
    }
    return send(res, 404, { errors: [] });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return Object.assign(api, {
    url: `http://127.0.0.1:${port}/api/shared/v1`,
    apps,
    requests,
    logs,
    close: () => new Promise<void>((r) => server.close(() => r())),
  });
}
