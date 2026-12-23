import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const TOKEN = 'good-token';

type FakeApp = {
  id: string;
  name: string;
  icon: string | null;
  listed: boolean;
  version: number;
  consented?: string;
  /** Точки входа подтверждённой версии: от них считается дифф отказа consent_required. */
  entries?: Entry[];
  files: Record<string, string>;
  /** Секреты, которые объявляет текущая версия. */
  declared: string[];
  secrets: Set<string>;
  /** Боты текущей версии (`bots` в app.json) и кто к ним подключён. */
  bots: Record<string, { scopes: string[] }>;
  connected: Map<string, { id: number; scopes: string[] }>;
};

/** Боты пространства: у второго создатель не разрешил администраторам менять настройки. */
const BOTS: Record<string, { name: string; closed?: true }> = { 1234: { name: 'Отчёты' }, 77: { name: 'Личный', closed: true } };

type Rights = Record<string, string[]>;
type Entry = { fn: string; kind: string; rights: Rights };

const INTERNAL = new Set(['internalQuery', 'internalMutation', 'internalAction']);
const RIGHTS = ['callers', 'audiences', 'read', 'write', 'files', 'bot', 'user', 'as', 'fetch'] as const;

/** Точки входа как у платформы, упрощённо: открытые функции с их собственными объявлениями, без цепочек. */
const entriesOf = (functions: Record<string, Record<string, unknown>>): Entry[] =>
  Object.entries(functions).filter(([, f]) => !INTERNAL.has(String(f.kind))).sort(([a], [b]) => a.localeCompare(b)).map(([fn, f]) => {
    const db = (f.db ?? {}) as { read?: string[]; write?: string[] };
    const pachca = (f.pachca ?? {}) as { bot?: string[]; user?: string[]; as?: Record<string, string[]> };
    const callers = f.kind === 'webhook' ? ['webhook'] : f.kind === 'pachcaEvent' ? [`event:${String(f.event)}`]
      : Object.entries((f.callers ?? {}) as Record<string, boolean>).filter(([, on]) => on).map(([k]) => k);
    const all: Rights = { callers, audiences: (f.audiences as string[]) ?? [], read: db.read ?? [], write: db.write ?? [],
      files: f.files ? [String(f.files)] : [], bot: pachca.bot ?? [], user: pachca.user ?? [],
      as: Object.entries(pachca.as ?? {}).flatMap(([name, scopes]) => scopes.map((s) => `${name}:${s}`)), fetch: (f.fetch as string[]) ?? [] };
    return { fn, kind: String(f.kind), rights: Object.fromEntries(RIGHTS.filter((k) => all[k]!.length).map((k) => [k, all[k]!])) };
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
  logs: { time: string; kind: string; text: string; allowed: boolean; reason?: string }[];
  sdk?: string;
  lose?: boolean;
  migrations?: string[];
  refusal?: { status: number; code: string; message: string; payload: unknown };
  /** Что делает POST /apps: `lost` создаёт и теряет ответ, `unreachable` теряет запрос, `invalid`, `denied`, `broken` (сбой внутри Пачки) и `unset` (платформа не настроена) отказывают. */
  create?: 'lost' | 'unreachable' | 'invalid' | 'denied' | 'broken' | 'unset';
  /** Чем отвечает GET /apps/{id}, если приложение создал другой вход. */
  hidden?: { status: number; code: string; message: string };
  /** Отказ 403 методу исходников. */
  denied?: { code: string; message: string };
  /** Ответ методов `/apps/{id}/bots`: `absent` метода нет, `narrow` у входа нет bots:write, `lost` платформа не ответила. */
  bots?: 'absent' | 'narrow' | 'lost';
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
    const botId = path.match(/^\/bots\/(\d+)$/)?.[1];
    if (botId) return BOTS[botId] && !BOTS[botId].closed ? send(res, 200, { data: { id: Number(botId), name: BOTS[botId].name } }) : refuse(res, 403, 'not_authorized', 'Действие запрещено');
    const m = path.match(/^\/apps(?:\/([^/]+))?(?:\/([a-z]+))?(?:\/([^/]+))?$/);
    if (!m) return send(res, 404, { errors: [] });
    const [, id, sub, name] = m;
    if (!id) {
      if (req.method === 'GET') return send(res, 200, { data: [...apps.values()].map(({ files: _f, declared: _d, secrets: _s, bots: _b, connected: _c, ...a }) => a) });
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
      const app: FakeApp = { id: own ?? `app${String(next++).padStart(9, '0')}`, name: String(body!.name), icon: null, listed: false, version: 0, files: {}, declared: [], secrets: new Set(), bots: {}, connected: new Map() };
      apps.set(app.id, app);
      if (mode === 'lost') return refuse(res, 502, 'service_unavailable', 'Платформа приложений недоступна');
      return send(res, 201, { data: { id: app.id, name: app.name, icon: null, listed: false, version: 0 } });
    }
    const app = apps.get(id);
    if (!app) return refuse(res, 404, 'not_found', 'Не найдено');
    const view = () => ({ id: app.id, name: app.name, icon: app.icon, listed: app.listed, version: app.version });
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
      const b = body as { app: Record<string, unknown> & { functions?: Record<string, Record<string, unknown>> }; base_version: number; approve?: string; force?: boolean; source?: Record<string, string> };
      if (b.base_version !== app.version && !b.force) return refuse(res, 409, 'version_conflict', 'Версия не та', { version: app.version });
      if (api.sdk && b.app.sdk !== api.sdk) {
        return refuse(res, 409, 'sdk_outdated', `Приложение собрано на @pachca/app-sdk ${String(b.app.sdk)}, платформа принимает версии не ниже ${api.sdk}. ` +
          'Обновите SDK в папке приложения (npm i @pachca/app-sdk@latest @pachca/app-react@latest), пересоберите и загрузите заново: npx pachca-app ship');
      }
      if (api.refusal) return refuse(res, api.refusal.status, api.refusal.code, api.refusal.message, api.refusal.payload);
      const perms = permissions(b.app);
      const items = [{ kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create', new: app.version > 0 && app.consented !== perms }];
      const entries = entriesOf(b.app.functions ?? {});
      const migrations = app.version === 0 ? ['Таблица _scheduled создана', 'Индекс _scheduled.by_state создан', 'Таблица tasks создана'] : api.migrations ?? [];
      if (app.consented !== perms && b.approve !== hashOf(perms)) {
        return refuse(res, 409, 'consent_required', 'Права изменились', { hash: hashOf(perms), items, entries, diff: diffOf(app.entries ?? [], entries), migrations });
      }
      app.consented = perms;
      app.entries = entries;
      app.version++;
      app.files = b.source ?? {};
      app.declared = secretsOf(b.app);
      app.bots = (b.app.bots ?? {}) as FakeApp['bots'];
      if (api.lose) {
        api.lose = false;
        return refuse(res, 502, 'service_unavailable', 'Платформа приложений не ответила. Повторите загрузку той же сборкой (npx pachca-app ship): ' +
          'если версия уже загружена, платформа вернёт её и права приложения обновятся');
      }
      return send(res, 200, { data: { version: app.version, hash: `h${app.version}`, items, migrations, warnings: [] } });
    }
    if (sub === 'source' && api.denied) return refuse(res, 403, api.denied.code, api.denied.message);
    if (sub === 'source') return app.version ? send(res, 200, { data: { version: app.version, files: app.files } }) : refuse(res, 404, 'not_found', 'Версий нет');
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
    if (sub === 'bots' && api.bots !== 'absent') {
      const row = (n: string) => {
        const scopes = app.bots[n]?.scopes ?? [];
        const functions = (app.entries ?? []).filter((e) => e.rights.as?.some((r) => r.startsWith(`${n}:`))).map((e) => e.fn);
        const c = app.connected.get(n);
        const missing = c ? scopes.filter((s) => !c.scopes.includes(s)) : [];
        return {
          name: n, scopes, functions, status: !c ? 'not_connected' : missing.length ? 'scopes_missing' : 'connected', bot: c ? { id: c.id, name: BOTS[c.id]!.name, suspended: false } : null,
          granted_scopes: c?.scopes ?? [], missing_scopes: missing, connected_by_id: c ? 12 : null, connected_at: c ? '2026-12-23T08:00:00.000Z' : null,
          last_used_at: null, last_function: null, last_method: null,
        };
      };
      if (req.method === 'GET') return send(res, 200, { data: [...new Set([...Object.keys(app.bots), ...app.connected.keys()])].sort().map(row) });
      if (api.bots === 'lost') return refuse(res, 502, 'service_unavailable', 'Платформа приложений не ответила. Повторите подключение: до этого бот может не работать');
      if (req.method === 'DELETE') {
        app.connected.delete(name!);
        return send(res, 204);
      }
      if (api.bots === 'narrow') return send(res, 403, { error: 'insufficient_scope', error_description: 'Insufficient scope. Required: bots:write' });
      const b = body as { bot_id: number; scopes: string[] };
      if (!BOTS[b.bot_id]) return refuse(res, 422, 'invalid', 'Подключить можно действующего бота этого пространства, кроме системных и ботов приложений');
      if (BOTS[b.bot_id]!.closed) {
        return refuse(res, 403, 'not_authorized', 'Нужны права на бота: они есть у его создателя и у администраторов, если создатель разрешил им менять бота');
      }
      app.connected.set(name!, { id: b.bot_id, scopes: b.scopes });
      return send(res, 200, { data: row(name!) });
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
