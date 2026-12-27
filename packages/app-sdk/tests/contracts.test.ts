import { cpSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import type { BuiltFunction, BuiltFunctions } from '../src/app.ts';
import { AuthError, DEFAULT_API, resolveApi } from '../src/cli/api.ts';
import { CliError } from '../src/cli/io.ts';
import { main } from '../src/cli/main.ts';
import { saveState } from '../src/cli/state.ts';
import { botAccess, botLinks, botProblems, contractLoader, linkText, onlineCheck, reasonText, requireBotAccess } from '../src/cli/contracts.ts';
import { DEFAULT_LIMITS } from '../src/limits.ts';
import { resolveContracts } from '../src/build/apps.ts';
import { api, cliError, fakeIo, limitSources, type Call } from './io.ts';

const ID = 'lzvwvexo2ccq';
const COPY = 'qwertyuiop12';
const OWN = 'bcdefa123456';
const BOT = 91234;
const O = (properties: Record<string, unknown> = {}, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const S = { type: 'string' };
const N = { type: 'number' };

const live = (fn: string, kind: string, more: Record<string, unknown> = {}) => ({ fn, kind, docs: fn, args: O(), returns: N, callers: { ui: true, api: true }, audiences: [], ...more });
const FUNCTIONS = [
  live('reports.sql', 'action', { docs: 'Выполняет вопрос', args: O({ question: S }), returns: O({ rows: N }), scopes: ['chats:read'] }),
  live('reports.saved', 'query', { returns: { type: 'array', items: S } }),
  live('reports.refresh', 'job', { args: O({ day: S }), audiences: ['analysts'] }),
  live('reports.personal', 'action', { requires_direct_user: true }),
  live('reports.screen', 'query', { callers: { ui: true, api: false } }),
];

type Reply = object | null | { refuse: number; code?: string } | 'offline' | 'no login';
/** Папка приложения и Пачка: ответ `data` по адресу, `refuse` это отказ API, `offline` обрыв. */
function setup(over: Record<string, Reply> = {}, opts: { own?: boolean; login?: boolean } = {}) {
  const replies: Record<string, Reply> = {
    '/apps': [],
    [`/apps/${ID}/contract`]: FUNCTIONS,
    [`/apps/${ID}/access`]: { rules: [{ roles: ['admin'] }] },
    [`/apps/${ID}/audiences`]: [{ key: 'analysts', name: 'Аналитики', docs: 'Строят отчёты', rules: [{ tags: [86] }] }],
    [`/apps/${OWN}`]: { id: OWN, name: 'Заявки', version: 2, bot_id: BOT },
    ...over,
  };
  const exec = (c: Call) => {
    if (c.args[0] === '--version') return opts.login === false ? { missing: true, status: null } : { stdout: '@pachca/cli/0.0.0 darwin-arm64\n' };
    const r = replies[c.args[2]!];
    if (r === 'no login') return cliError({ error: 'Token not found', type: 'PACHCA_AUTH_ERROR', code: null });
    if (r === 'offline') return cliError({ error: 'timeout', type: 'PACHCA_TIMEOUT_ERROR', code: null });
    if (r === undefined) return cliError({ error: 'system: Не найдено', field: 'system', code: 404, type: 'PACHCA_API_ERROR', validation_code: 'not_found' });
    if (r && 'refuse' in r) return cliError({ error: 'system: Отказ', field: 'system', code: r.refuse, type: 'PACHCA_API_ERROR', validation_code: r.code });
    return { stdout: `${JSON.stringify({ data: r })}\n` };
  };
  const f = fakeIo({ exec });
  writeFileSync(join(f.dir, 'schema.ts'), '');
  if (opts.own !== false) saveState(f.dir, DEFAULT_API, 'production', OWN, 2);
  const bind = (id = ID) => {
    const pkg = join(f.dir, 'node_modules', '@pachca');
    mkdirSync(pkg, { recursive: true });
    if (!existsSync(join(pkg, 'app-sdk'))) symlinkSync(fileURLToPath(new URL('../src', import.meta.url)), join(pkg, 'app-sdk'), 'junction');
    writeFileSync(join(f.dir, 'apps.ts'), `import { app } from '@pachca/app-sdk/server';\nexport const metabaseApp = app({ id: '${id}' });\n`);
  };
  return {
    ...f, bind, replies,
    routes: () => f.execs.filter((c) => c.args[0] === 'api').map((c) => `${c.args[1]} ${c.args[2]}`),
    run: (...args: string[]) => main(args, f.io),
  };
}

const ENDPOINT = `/apps/${ID}/contract`;
type Fixture = ReturnType<typeof setup>;
async function resolve(t: Fixture, mode = 'production') {
  const { loadContract, live } = contractLoader(t.io, async () => api);
  const contracts = await resolveContracts(t.dir, mode, {}, loadContract, t.io.err);
  return { contracts, live };
}

describe('контракты приложений из apps.ts', () => {
  test('без объявлений нет запросов к API или требований к установленному CLI', async () => {
    const t = setup();
    const loader = contractLoader(t.io, async () => { throw new Error('Вход не нужен'); }, true);
    expect(await resolveContracts(t.dir, 'production', {}, loader.loadContract)).toEqual({});
    expect(t.execs).toEqual([]);
  });

  test('один короткий GET по id, в типах только доступные для вызова извне функции', async () => {
    const t = setup();
    t.bind();
    const { contracts, live } = await resolve(t);
    expect(t.routes()).toEqual([`GET ${ENDPOINT}`]);
    expect(t.execs[0]!.args).toEqual(expect.arrayContaining(['--timeout', '5', '--no-retry']));
    expect(live.get('metabase')?.id).toBe(ID);
    expect(contracts.metabase).toEqual({
      id: ID,
      functions: {
        'reports.refresh': { kind: 'job', docs: 'reports.refresh', args: O({ day: S }), returns: N },
        'reports.saved': { kind: 'query', docs: 'reports.saved', args: O(), returns: { type: 'array', items: S } },
        'reports.sql': { kind: 'action', docs: 'Выполняет вопрос', args: O({ question: S }), returns: O({ rows: N }), scopes: ['chats:read'] },
      },
    });
    expect(existsSync(join(t.dir, 'apps'))).toBe(false);
  });

  test('успешный ответ заменяет кеш, включая удалённые методы и изменившиеся права', async () => {
    const t = setup();
    t.bind();
    await resolve(t);
    t.replies[ENDPOINT] = [live('reports.saved', 'query', { scopes: ['profile:read'] })];
    const { contracts } = await resolve(t);
    expect(Object.keys(contracts.metabase!.functions)).toEqual(['reports.saved']);
    expect(contracts.metabase!.functions['reports.saved']!.scopes).toEqual(['profile:read']);
    t.replies[ENDPOINT] = 'offline';
    const cached = await resolve(t);
    expect(cached.contracts).toEqual(contracts);
    expect(cached.live.size).toBe(0);
    expect(t.err()).toContain('контракт из кеша');
  });

  test('права и команды бота используют актуальный id из apps.ts, старый кеш не подходит', async () => {
    const t = setup();
    t.bind();
    await resolve(t);
    t.replies[ENDPOINT] = 'offline';
    await expect(resolve(t, 'staging')).rejects.toThrow('нет контракта в кеше');
    const copy = setup({ [`/apps/${COPY}/contract`]: 'offline' });
    copy.bind(COPY);
    cpSync(join(t.dir, '_generated'), join(copy.dir, '_generated'), { recursive: true });
    await expect(resolve(copy)).rejects.toThrow('нет контракта в кеше');
    copy.replies[`/apps/${COPY}/contract`] = FUNCTIONS;
    const { live } = await resolve(copy);
    expect(live.get('metabase')?.id).toBe(COPY);
    copy.replies[`/apps/${COPY}/access`] = { rules: [{ users: [BOT] }] };
    copy.replies[`/apps/${COPY}/audiences`] = [{ key: 'analysts', rules: [{ users: [BOT] }] }];
    await expect(requireBotAccess(copy.io, api, { mode: 'production' }, BY_BOT, live, () => {}, 'ship')).resolves.toBe(true);
    expect(copy.routes()).toContain(`GET /apps/${COPY}/access`);
    expect(copy.routes()).not.toContain(`GET /apps/${ID}/access`);
  });

  test('некорректное имя функции не попадает в генерацию, описание безопасно для терминала', async () => {
    const t = setup({ [ENDPOINT]: [live('a.b"; process.exit()', 'query'), live('__proto__.x', 'query'), live('deals.list', 'query', { docs: 'Сделки\u001b[31m\nвсе' })] });
    t.bind();
    const { contracts } = await resolve(t);
    expect(Object.keys(contracts.metabase!.functions)).toEqual(['deals.list']);
    expect(contracts.metabase!.functions['deals.list']!.docs).toBe('Сделки [31m все');
  });

  test('обе фазы одной публикации используют одинаковый ответ, смена id останавливает сборку', async () => {
    const t = setup();
    const loader = contractLoader(t.io, async () => api, true);
    expect(await loader.loadContract(ID, 'metabase')).toEqual(FUNCTIONS);
    t.replies[ENDPOINT] = [];
    expect(await loader.loadContract(ID, 'metabase')).toEqual(FUNCTIONS);
    await expect(loader.loadContract(COPY, 'metabase')).rejects.toThrow('изменился id');
    expect(t.routes()).toEqual([`GET ${ENDPOINT}`]);
  });

  test('вызов собственного приложения отклоняется до запроса', async () => {
    const t = setup();
    t.bind(OWN);
    await expect(resolve(t)).rejects.toThrow('само приложение');
    expect(t.routes()).toEqual([]);
  });

  test('ошибка авторизации и некорректный ответ не разрешают использовать кеш', async () => {
    const t = setup();
    t.bind();
    await resolve(t);
    for (const reply of [{ refuse: 401 }, { refuse: 403, code: 'not_authorized' }, null, {}]) {
      t.replies[ENDPOINT] = reply;
      await expect(resolve(t)).rejects.toThrow();
    }
    expect(t.err()).not.toContain('контракт из кеша');
  });

  test('без CLI проверка объясняет, как установить его', async () => {
    const t = setup({}, { login: false });
    t.bind();
    expect(await t.run('check')).toBe(1);
    expect(t.err()).toContain('CLI Пачки не установлен');
    expect(t.routes()).toEqual([]);
  });

  test('ответ 404 не подменяется старым контрактом', async () => {
    const t = setup();
    t.bind();
    await resolve(t);
    t.replies[ENDPOINT] = { refuse: 404, code: 'not_found' };
    await expect(resolve(t)).rejects.toThrow(ID);
    expect(t.err()).not.toContain('контракт из кеша');
  });

  test.each(['check', 'build', 'preview'])('%s запрашивает контракт до проверки кода, без кеша при обрыве сообщает причину', async (cmd) => {
    const t = setup({ [ENDPOINT]: 'offline' });
    t.bind();
    const result = await t.run(cmd, '--profile', 'work', ...(cmd === 'preview' ? ['--shots'] : []));
    expect(t.execs.find((c) => c.args[2] === ENDPOINT)?.args).toEqual(expect.arrayContaining(['--profile', 'work']));
    expect(t.routes()).toEqual([`GET ${ENDPOINT}`]);
    expect(result).toBe(3);
    expect(t.err()).toContain('нет контракта в кеше');
  });

  test('ship требует свежий ответ даже с пригодным кешем, до публикации не доходит', async () => {
    const t = setup();
    t.bind();
    await resolve(t);
    for (const [failure, exit] of [['offline', 8], [{ refuse: 503, code: 'service_unavailable' }, 8], [{ refuse: 403, code: 'not_authorized' }, 1]] as const) {
      t.replies[ENDPOINT] = failure;
      t.execs.length = 0;
      expect(await t.run('ship')).toBe(exit);
      expect(t.routes()).toEqual(['GET /apps', `GET ${ENDPOINT}`]);
    }
    expect(t.err()).not.toContain('контракт из кеша');
  });
});

const action = (apps: BuiltFunction['apps']): BuiltFunction => ({ kind: 'action', docs: 'x', apps });
const BY_USER = { 'report.build': action({ metabase: { user: ['reports.sql'] } }) };
const BY_BOT = { 'report.nightly': action({ metabase: { bot: ['reports.refresh', 'reports.saved'] } }) };
const verifyAll = async (t: Fixture) => {
  const loader = contractLoader(t.io, async () => api, true);
  await loader.loadContract(ID, 'metabase');
  return loader.live.get('metabase')!.functions;
};

describe('доступ бота', () => {
  test('команды открывают только названные функции, прежние правила остаются, доступ никто не меняет', async () => {
    const t = setup();
    const functions = (await verifyAll(t)).filter((f) => f.fn === 'reports.refresh' || f.fn === 'reports.saved');
    expect(await botAccess(t.io, api, ID, BOT, functions)).toEqual({
      closed: ['reports.saved', 'reports.refresh'],
      commands: [
        `pachca apps update-access ${ID} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`,
        `pachca apps update-audience ${ID} analysts --rules '[{"tags":[86]},{"users":[${BOT}]}]'`,
      ],
    });
    const saved = functions.filter((f) => f.fn === 'reports.saved');
    expect((await botAccess(t.io, api, ID, BOT, saved)).commands).toEqual([`pachca apps update-access ${ID} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`]);
    expect(t.routes().every((r) => r.startsWith('GET '))).toBe(true);
  });

  test('приложение открыто всем сотрудникам (rules: null): в команде роли сотрудников и бот', async () => {
    const t = setup({ [`/apps/${ID}/access`]: { rules: null }, [`/apps/${ID}/contract`]: [FUNCTIONS[1]!] });
    expect((await botAccess(t.io, api, ID, BOT, await verifyAll(t))).commands).toEqual([
      `pachca apps update-access ${ID} --rules '[{"roles":["owner","admin","user"]},{"users":[${BOT}]}]'`,
    ]);
  });

  test('бот уже в доступе и аудитории: команд нет', async () => {
    const rules = [{ users: [1, BOT] }];
    const t = setup({ [`/apps/${ID}/access`]: { rules }, [`/apps/${ID}/audiences`]: [{ key: 'analysts', name: 'А', docs: 'Б', rules }] });
    expect(await botAccess(t.io, api, ID, BOT, await verifyAll(t))).toEqual({ closed: [], commands: [] });
  });

  test('бот видит приложение, но не входит в аудиторию функции', async () => {
    const { log } = await required({ [`/apps/${ID}/access`]: { rules: [{ users: [BOT] }] } });
    expect(log[0]).toContain(`боту ${BOT} не открыта reports.refresh (metabase)`);
    expect(log[0]).not.toContain('update-access');
  });

  const required = async (over: Record<string, Reply>, functions: Record<string, BuiltFunction> = BY_BOT, opts: { own?: boolean; app?: string } = {}) => {
    const t = setup(over, { own: opts.own });
    const { live, loadContract } = contractLoader(t.io, async () => api, true);
    await loadContract(ID, 'metabase');
    const log: string[] = [];
    const r = await requireBotAccess(t.io, api, { mode: 'production', app: opts.app }, functions, live, (m) => void log.push(m), 'npx pachca-app ship').catch((e: unknown) => e as CliError);
    return { t, r, log };
  };

  test('ship со второй загрузки: закрытая боту функция это код 6 и команды, открытая загрузке не мешает', async () => {
    const { r, log } = await required({});
    expect(r).toBeInstanceOf(CliError);
    expect(r).toMatchObject({ exitCode: 6 });
    expect(log).toHaveLength(1);
    expect(log[0]).toContain(`боту ${BOT} не открыты reports.saved, reports.refresh (metabase)`);
    expect(log[0]).toContain(`pachca apps update-access ${ID} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`);
    const rules = [{ users: [BOT] }];
    const open = await required({ [`/apps/${ID}/access`]: { rules }, [`/apps/${ID}/audiences`]: [{ key: 'analysts', name: 'А', docs: 'Б', rules }] });
    expect([open.r, open.log]).toEqual([true, []]);
  });

  test('первая загрузка: доступ нужен до публикации', async () => {
    expect((await required({}, BY_BOT, { own: false })).r).toMatchObject({ exitCode: 3 });
    expect((await required({ [`/apps/${OWN}`]: { id: OWN, name: 'Заявки', version: 0, bot_id: BOT } })).r).toMatchObject({ exitCode: 6 });
    expect((await required({ [`/apps/${OWN}`]: { id: OWN, name: 'Заявки', version: 2, bot_id: null } })).r).toMatchObject({ exitCode: 3 });
    // ship --app из папки, которая ещё не загружалась: бот у того приложения
    expect((await required({}, BY_BOT, { own: false, app: OWN })).r).toMatchObject({ exitCode: 6 });
  });

  test('функции от имени сотрудника доступа бота не требуют, запросов о нём нет', async () => {
    const { t, r } = await required({}, BY_USER);
    expect(r).toBe(true);
    expect(t.routes()).toEqual([`GET /apps/${ID}/contract`]);
  });

  test('доступ не прочитать: код 8 и та же команда, нет прав: отказ Пачки как есть', async () => {
    const { r } = await required({ [`/apps/${ID}/access`]: { refuse: 503, code: 'service_unavailable' } });
    expect(r).toMatchObject({ exitCode: 8 });
    expect((r as CliError).message).toContain('Доступ бота к функциям других приложений не проверен. Повторите ту же команду: npx pachca-app ship');
    expect((await required({ [`/apps/${ID}/access`]: { refuse: 403, code: 'not_authorized' } })).r).toMatchObject({ status: 403 });
  });
});

test('подключения ботов: все объявленные права, функции, которым нужен бот, кто подключает и где', async () => {
  const path = `/apps/${OWN}/bots`;
  const grants = { quiz: { scopes: ['messages:create', 'chats:read'] } };
  const functions: BuiltFunctions = {
    'quiz.start': { kind: 'job', type: 'action', steps: { send: { type: 'action', pachca: { as: { quiz: ['messages:create'] } } } } },
    'quiz.chats': { kind: 'action', pachca: { as: { quiz: ['chats:read'] } } },
  };
  const verify = async (item: object) => {
    const links = await botLinks(setup({ [path]: [item] }).io, api, OWN, grants, functions);
    return { links, problems: botProblems(api, OWN, links) };
  };
  const bot = { name: 'quiz', bot_name: 'Викторина', active: true, scopes: ['messages:create'] };
  const who = `Подключает его владелец или администратор, который управляет приложением и токенами этого бота, в настройках приложения, вкладка «Боты»: https://app.pachca.com/integrations/apps/${OWN}`;
  expect((await verify(bot)).problems).toEqual([
    `bot_scope_missing: подключению бота quiz не выданы права chats:read. Нужно для quiz.chats. Уберите их из bot(...) или подключите бота заново. ${who}`,
  ]);
  expect((await verify({ ...bot, active: false })).problems).toEqual([`bot_not_connected: бот quiz не подключён. Нужно для quiz.start, шаг send; quiz.chats. ${who}`]);
  const full = await verify({ ...bot, scopes: grants.quiz.scopes });
  expect(full.problems).toEqual([]);
  expect(full.links.map(linkText)).toEqual(['quiz (Викторина), права messages:create, chats:read']);
  const unused = setup();
  expect(await botLinks(unused.io, api, OWN, {}, {})).toEqual([]);
  expect(unused.routes()).toEqual([]);
});

describe('онлайн-проверка в check', () => {
  const LIMITS = `/apps/${OWN}/limits`;
  const CONTRACT = 'контракт metabaseApp';
  const openRules = [{ users: [BOT] }];
  const OPEN: Record<string, Reply> = {
    [LIMITS]: { ...DEFAULT_LIMITS, source: limitSources() },
    [`/apps/${ID}/access`]: { rules: openRules },
    [`/apps/${ID}/audiences`]: [{ key: 'analysts', name: 'А', docs: 'Б', rules: openRules }],
    [`/apps/${OWN}/bots`]: [{ name: 'quiz', active: true, scopes: ['messages:create'] }],
  };
  const QUIZ = { quiz: { scopes: ['messages:create'] } };

  /** Как `check`: контракты, лимиты, потом боты. */
  async function verify(t: Fixture, functions: Record<string, BuiltFunction> = BY_BOT, bots: typeof QUIZ | undefined = QUIZ) {
    const online = onlineCheck(t.io, () => resolveApi(t.io, {}), { mode: 'production' });
    const contracts = await resolveContracts(t.dir, 'production', {}, online.loadContract);
    const limits = await online.loadLimits();
    await online.checkBots(functions, bots);
    return { contracts, limits, ...online.result() };
  }

  test('всё сверено: причин и нехватки нет, каждый адрес спрошен один раз', async () => {
    const t = setup(OPEN);
    t.bind();
    const r = await verify(t);
    expect(r).toMatchObject({ status: 'full', reasons: [], problems: [], limits: { source: limitSources(), values: DEFAULT_LIMITS } });
    expect(t.routes().sort()).toEqual([
      `GET /apps/${ID}/access`, `GET /apps/${ID}/audiences`, `GET /apps/${ID}/contract`, `GET /apps/${OWN}`, `GET /apps/${OWN}/bots`, `GET ${LIMITS}`,
    ].sort());
  });

  test('нет сети: сохранённый контракт подходит, но всё несверенное названо с причиной', async () => {
    const t = setup(OPEN);
    t.bind();
    const online = await verify(t);
    for (const path of Object.keys(t.replies)) t.replies[path] = 'offline';
    const r = await verify(t);
    expect(r.contracts).toEqual(online.contracts);
    expect(r).toMatchObject({ status: 'skipped', problems: [], limits: undefined });
    expect(r.reasons).toEqual([
      { kind: 'network', text: expect.stringContaining('Пачка не ответила'), who: 'Повторите npx pachca-app check позже', unchecked: [CONTRACT, 'лимиты пространства', 'доступ бота к metabaseApp', 'подключения ботов'] },
    ]);
  });

  test('не ответил один адрес: проверка частичная, остальное сверено', async () => {
    const t = setup({ ...OPEN, [LIMITS]: { refuse: 503, code: 'service_unavailable' } });
    t.bind();
    const r = await verify(t);
    expect(r.status).toBe('partial');
    expect(r.reasons).toMatchObject([{ kind: 'network', text: expect.stringContaining('Пачка ответила ошибкой'), unchecked: ['лимиты пространства'] }]);
    const known = { values: DEFAULT_LIMITS, source: limitSources('job_depth') };
    expect(reasonText(r.reasons[0]!, known)).toContain('Не сверено: лимиты пространства (взяты значения по умолчанию). Повторите');
    expect(reasonText(r.reasons[0]!, { ...known, receivedAt: '2026-12-27T10:00:00.000Z' })).toContain('лимиты пространства (взяты сохранённые 27.12.2026)');
  });

  test.each([
    ['CLI Пачки не установлен', false, 'CLI Пачки не установлен'],
    ['в CLI Пачки нет входа', true, 'нет входа в CLI Пачки или он истёк'],
  ])('%s: check не падает, причина и кто может войти названы отдельно', async (_, login, text) => {
    const first = setup(OPEN);
    first.bind();
    await verify(first);
    const t = setup(Object.fromEntries(Object.keys(OPEN).concat(ENDPOINT).map((path) => [path, 'no login' as const])), { login });
    t.bind();
    cpSync(join(first.dir, '_generated'), join(t.dir, '_generated'), { recursive: true });
    const r = await verify(t);
    expect(r.contracts.metabase!.functions).toHaveProperty(['reports.sql']);
    expect(r).toMatchObject({ status: 'skipped', problems: [] });
    expect(r.reasons).toEqual([{ kind: 'login', text, who: expect.stringContaining('владелец или администратор'), unchecked: [CONTRACT, 'лимиты пространства', 'доступ бота к metabaseApp', 'подключения ботов'] }]);
  });

  test('нет входа и нет сохранённого контракта: отказ объясняет, как войти', async () => {
    const t = setup({ ...OPEN, [ENDPOINT]: 'no login' });
    t.bind();
    await expect(verify(t)).rejects.toThrow(AuthError);
    await expect(verify(t)).rejects.toThrow('pachca auth login');
  });

  test('Пачка отказала в доступе: контракт из кеша не берётся, у лимитов причина и кто даёт права', async () => {
    const t = setup(OPEN);
    t.bind();
    await verify(t);
    t.replies[LIMITS] = { refuse: 403, code: 'not_authorized' };
    const r = await verify(t);
    expect(r.status).toBe('partial');
    expect(r.reasons).toMatchObject([{ kind: 'access', who: expect.stringContaining('у владельца и администраторов'), unchecked: ['лимиты пространства'] }]);
    t.replies[ENDPOINT] = { refuse: 403, code: 'not_authorized' };
    await expect(verify(t)).rejects.toThrow('владелец и администраторы');
  });

  test('приложение ещё не создано: Пачку не спрашивают, это отдельная причина', async () => {
    const t = setup(OPEN, { own: false });
    const r = await verify(t, {}, QUIZ);
    expect(r).toMatchObject({ status: 'skipped', reasons: [{ kind: 'app', who: expect.stringContaining('npx pachca-app ship'), unchecked: ['лимиты пространства', 'подключения ботов'] }] });
    expect(t.execs).toEqual([]);
  });

  test('закрытая функция и неподключённый бот это разные отказы, в каждом сказано, кто исправит', async () => {
    const t = setup({ ...OPEN, [`/apps/${ID}/access`]: { rules: [{ roles: ['admin'] }] }, [`/apps/${OWN}/bots`]: [] });
    t.bind();
    const r = await verify(t);
    expect(r.status).toBe('full');
    expect(r.problems).toMatchObject([
      { kind: 'binding', text: expect.stringMatching(/^bot_not_connected: бот quiz не подключён\. Подключает его владелец или администратор/) },
      { kind: 'access', text: expect.stringMatching(/не открыты reports\.saved, reports\.refresh \(metabase\)[\s\S]*Владелец или администратор выполняет:[\s\S]*update-access/) },
    ]);
  });
});
