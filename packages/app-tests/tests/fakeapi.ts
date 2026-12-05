import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const TOKEN = 'good-token';

type FakeApp = {
  id: string;
  name: string;
  icon: string | null;
  visibility: string;
  version: number;
  consented?: string;
  files: Record<string, string>;
  secrets: Set<string>;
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

/** Права версии: подключения и хосты из manifest и объявления функций без описаний, аргументов и результата. */
const permissions = (manifest: Record<string, unknown>, functions: Record<string, Record<string, unknown>> = {}) => {
  const { protocol: _p, sdk: _s, ...rest } = manifest;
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
      if (req.method === 'GET') return send(res, 200, { data: [...apps.values()].map(({ files: _f, secrets: _s, ...a }) => a) });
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
      const app: FakeApp = { id: own ?? `app${String(next++).padStart(9, '0')}`, name: String(body!.name), icon: null, visibility: 'private', version: 0, files: {}, secrets: new Set() };
      apps.set(app.id, app);
      if (mode === 'lost') return refuse(res, 502, 'service_unavailable', 'Платформа приложений недоступна');
      return send(res, 201, { data: { id: app.id, name: app.name, icon: null, visibility: 'private', version: 0 } });
    }
    const app = apps.get(id);
    if (!app) return refuse(res, 404, 'not_found', 'Не найдено');
    const view = () => ({ id: app.id, name: app.name, icon: app.icon, visibility: app.visibility, version: app.version });
    if (!sub) {
      if (req.method === 'GET') {
        if (api.hidden) return refuse(res, api.hidden.status, api.hidden.code, api.hidden.message);
        return send(res, 200, { data: view() });
      }
      if (req.method === 'PUT') {
        Object.assign(app, Object.fromEntries(Object.entries(body!).filter(([k]) => ['name', 'icon', 'visibility'].includes(k))));
        return send(res, 200, { data: view() });
      }
      apps.delete(id);
      return send(res, 204);
    }
    if (sub === 'versions') {
      const b = body as { manifest: Record<string, unknown>; functions?: Record<string, Record<string, unknown>>; base_version: number; approve?: string; force?: boolean; source?: Record<string, string> };
      if (b.base_version !== app.version && !b.force) return refuse(res, 409, 'version_conflict', 'Версия не та', { version: app.version });
      if (api.sdk && b.manifest.sdk !== api.sdk) {
        return refuse(res, 409, 'sdk_outdated', `Приложение собрано на @pachca/app-sdk ${String(b.manifest.sdk)}, платформа принимает версии не ниже ${api.sdk}. ` +
          'Обновите SDK в папке приложения (npm i @pachca/app-sdk@latest @pachca/app-react@latest), пересоберите и загрузите заново: npx pachca-app ship');
      }
      if (api.refusal) return refuse(res, api.refusal.status, api.refusal.code, api.refusal.message, api.refusal.payload);
      const perms = permissions(b.manifest, b.functions);
      const items = [{ kind: 'bot', text: 'Отправка сообщений', scope: 'messages:create', new: app.consented !== perms }];
      if (app.consented !== perms && b.approve !== hashOf(perms)) return refuse(res, 409, 'consent_required', 'Права изменились', { hash: hashOf(perms), items });
      app.consented = perms;
      app.version++;
      app.files = b.source ?? {};
      if (api.lose) {
        api.lose = false;
        return refuse(res, 502, 'service_unavailable', 'Платформа приложений не ответила. Повторите загрузку той же сборкой (npx pachca-app ship): ' +
          'если версия уже загружена, платформа вернёт её и права приложения обновятся');
      }
      return send(res, 200, { data: { version: app.version, hash: `h${app.version}`, items, migrations: app.version === 1 ? ['Таблица _scheduled создана', 'Индекс _scheduled.by_state создан', 'Таблица tasks создана'] : api.migrations ?? [], warnings: [] } });
    }
    if (sub === 'source' && api.denied) return refuse(res, 403, api.denied.code, api.denied.message);
    if (sub === 'source') return app.version ? send(res, 200, { data: { version: app.version, files: app.files } }) : refuse(res, 404, 'not_found', 'Версий нет');
    if (sub === 'logs') return send(res, 200, { data: logs.slice(0, Number(url.searchParams.get('n') ?? 50)) });
    if (sub === 'secrets') {
      if (req.method === 'GET') return send(res, 200, { data: [...app.secrets].sort().map((name) => ({ name, declared: name !== 'OLD_KEY', set: true })) });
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
