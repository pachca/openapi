// `use` и сверка контрактов других приложений: файл apps/<имя>.json, доступ бота и все исходы на CLI Пачки понарошку.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import type { BuiltFunction } from '../src/app.ts';
import { DEFAULT_API } from '../src/cli/api.ts';
import { CliError } from '../src/cli/io.ts';
import { main } from '../src/cli/main.ts';
import { saveState } from '../src/cli/state.ts';
import { connectedBotProblems, botAccess, botWarnings, modeWarnings, requireBotAccess, requireContracts, skippedText, verifyContracts } from '../src/cli/use.ts';
import { api, cliError, fakeIo, type Call } from './io.ts';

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
  live('reports.screen', 'query', { callers: { ui: true, api: false } }),
];

type Reply = object | null | { refuse: number; code?: string } | 'offline';
/** Папка приложения и Пачка: ответ `data` по адресу, `refuse` это отказ API, `offline` обрыв. */
function setup(over: Record<string, Reply> = {}, opts: { own?: boolean; login?: boolean } = {}) {
  const replies: Record<string, Reply> = {
    [`/apps/${ID}`]: { id: ID, name: 'Отчёты', version: 14, bot_id: 555 },
    [`/apps/${ID}/contract`]: FUNCTIONS,
    [`/apps/${ID}/access`]: { rules: [{ roles: ['admin'] }] },
    [`/apps/${ID}/audiences`]: [{ key: 'analysts', name: 'Аналитики', docs: 'Строят отчёты', rules: [{ tags: [86] }] }],
    [`/apps/${OWN}`]: { id: OWN, name: 'Заявки', version: 2, bot_id: BOT },
    ...over,
  };
  const exec = (c: Call) => {
    if (c.args[0] === '--version') return opts.login === false ? { missing: true, status: null } : { stdout: '@pachca/cli/0.0.0 darwin-arm64\n' };
    const r = replies[c.args[2]!];
    if (r === 'offline') return cliError({ error: 'timeout', type: 'PACHCA_TIMEOUT_ERROR', code: null });
    if (r === undefined) return cliError({ error: 'system: Не найдено', field: 'system', code: 404, type: 'PACHCA_API_ERROR', validation_code: 'not_found' });
    if (r && 'refuse' in r) return cliError({ error: 'system: Отказ', field: 'system', code: r.refuse, type: 'PACHCA_API_ERROR', validation_code: r.code });
    return { stdout: `${JSON.stringify({ data: r })}\n` };
  };
  const f = fakeIo({ exec });
  writeFileSync(join(f.dir, 'schema.ts'), '');
  if (opts.own !== false) saveState(f.dir, DEFAULT_API, 'production', OWN, 2);
  const file = (name = 'metabase') => join(f.dir, 'apps', `${name}.json`);
  return {
    ...f,
    file,
    contract: (name?: string) => JSON.parse(readFileSync(file(name), 'utf8')) as Record<string, any>,
    routes: () => f.execs.filter((c) => c.args[0] === 'api').map((c) => `${c.args[1]} ${c.args[2]}`),
    run: (...args: string[]) => main(['use', ...args], f.io),
    write: (name: string, contract: unknown) => {
      mkdirSync(join(f.dir, 'apps'), { recursive: true });
      writeFileSync(file(name), JSON.stringify(contract));
    },
  };
}

const CONTRACT = {
  id: ID, name: 'Отчёты', version: 14,
  functions: {
    'reports.refresh': { kind: 'job', docs: 'Обновляет', args: O({ day: S }) },
    'reports.saved': { kind: 'query', docs: 'Список', args: O(), returns: { type: 'array', items: S } },
    'reports.sql': { kind: 'action', docs: 'Выполняет', args: O({ question: S }), returns: O({ rows: N }), scopes: ['chats:read'] },
  },
};

describe('use <id> --as <имя>', () => {
  test('новая привязка: файл контракта, права, доступ сотрудников и как открыть функции боту', async () => {
    const t = setup();
    expect(await t.run(ID, '--as', 'metabase')).toBe(0);
    const { functions, ...head } = t.contract();
    expect(head).toEqual({ id: ID, name: 'Отчёты', version: 14 });
    // Функция только для экрана другим приложениям не открыта, у задания нет returns
    expect(Object.keys(functions)).toEqual(['reports.refresh', 'reports.saved', 'reports.sql']);
    expect(functions['reports.refresh']).toEqual({ kind: 'job', docs: 'reports.refresh', args: O({ day: S }) });
    expect(functions['reports.sql']).toEqual({ kind: 'action', docs: 'Выполняет вопрос', args: O({ question: S }), returns: O({ rows: N }), scopes: ['chats:read'] });
    const err = t.err();
    expect(err).toContain('✔ apps/metabase.json: приложение «Отчёты», версия 14, 3 функции, открытые другим приложениям\n');
    expect(err).toMatch(/reports\.sql +action +нужно согласие сотрудника: chats:read\n/);
    expect(err).toContain('В коде: import { metabaseApp } from "../_generated/apps", вызов ctx.apps(metabaseApp).\n');
    expect(err).toContain('Сотрудник вызывает функцию, если ему открыто приложение «Отчёты» и он входит в её аудитории.\n');
    // Кода с вызовом ещё нет: какой доступ нужен боту, неизвестно, и открывать всё подряд команда не предлагает
    expect(err).toContain('Если функции будет вызывать бот вашего приложения, объявите их в apps и выполните npx pachca-app use: он покажет команды доступа.\n');
    expect(err).not.toContain('pachca apps update');
    expect(t.routes()).toEqual([`GET /apps/${ID}`, `GET /apps/${ID}/contract`]);
  });

  test('функциям нужны права сотрудника: о доступе бота не говорится, боту их не вызвать', async () => {
    const t = setup({ [`/apps/${ID}/contract`]: [FUNCTIONS[0]!] });
    expect(await t.run(ID, '--as', 'metabase')).toBe(0);
    expect(t.err()).not.toContain('бот вашего приложения');
    expect(t.routes()).not.toContain(`GET /apps/${ID}/access`);
  });

  test('нет открытых функций или версии: отказ, файл не пишется', async () => {
    const cases: Record<string, Reply>[] = [{ [`/apps/${ID}/contract`]: [FUNCTIONS[3]!] }, { [`/apps/${ID}`]: { id: ID, name: 'Отчёты', version: 0 } }];
    for (const over of cases) {
      const t = setup(over);
      expect(await t.run(ID, '--as', 'metabase')).toBe(1);
      expect(t.err()).toContain('У приложения «Отчёты» нет функций, открытых другим приложениям: его автор добавляет callers: { api: true }');
      expect(existsSync(t.file())).toBe(false);
    }
  });

  test('id своего приложения, чужое приложение, id и имя не по маске', async () => {
    const t = setup();
    expect(await t.run(OWN, '--as', 'metabase')).toBe(1);
    expect(t.err()).toContain(`${OWN} это само приложение: его функции вызывают через calls`);
    expect(await t.run(COPY, '--as', 'metabase')).toBe(1);
    expect(t.err()).toContain(`${COPY}: приложения нет в этом пространстве`);
    const before = t.execs.length;
    expect(await t.run('https://app.pachca.com/app/x', '--as', 'metabase')).toBe(2);
    expect(await t.run(ID, '--as', 'Meta Base')).toBe(2);
    expect(await t.run(ID, '--as', '../../etc')).toBe(2);
    // Имя становится переменной в _generated/apps.ts
    expect(await t.run(ID, '--as', 'sales-bi')).toBe(2);
    expect(t.err()).toContain('--as: имя это строчные латинские буквы, цифры и _, с буквы, до 32 символов');
    expect(await t.run(ID, '--as', 'new')).toBe(2);
    expect(t.err()).toContain('--as: new это служебное слово JavaScript');
    expect(t.execs).toHaveLength(before);
    expect(existsSync(join(t.dir, 'apps'))).toBe(false);
  });

  test('нет входа или прав: текст CLI Пачки, файл не пишется', async () => {
    const t = setup({}, { login: false });
    expect(await t.run(ID, '--as', 'metabase')).toBe(1);
    expect(t.err()).toContain('CLI Пачки не установлен');
    const role = setup({ [`/apps/${ID}`]: { refuse: 403, code: 'not_authorized' } });
    expect(await role.run(ID, '--as', 'metabase')).toBe(1);
    expect(role.err()).toContain('Приложениями управляют владелец и администраторы пространства');
    expect(existsSync(role.file())).toBe(false);
  });

  test('чужие имена: функция не по маске пропущена, управляющих символов нет ни в файле, ни в терминале', async () => {
    const t = setup({
      [`/apps/${ID}`]: { id: ID, name: 'Отчёты\u001b[2J\nГотово', version: 1 },
      [`/apps/${ID}/contract`]: [live('a.b"; process.exit()', 'query'), live('__proto__.x', 'query'), live('deals.list', 'query', { docs: 'Сделки\u001b[31m\nвсе' })],
    });
    expect(await t.run(ID, '--as', 'crm')).toBe(0);
    expect(Object.keys(t.contract('crm').functions)).toEqual(['deals.list']);
    expect(t.contract('crm').functions['deals.list'].docs).toBe('Сделки [31m все');
    expect(t.contract('crm').name).toBe('Отчёты [2J Готово');
    expect(t.err()).not.toContain('\u001b');
  });

  test('чужой файл с этим именем не затирается', async () => {
    const t = setup();
    t.write('metabase', { rows: [] });
    expect(await t.run(ID, '--as', 'metabase')).toBe(1);
    expect(t.err()).toContain('apps/metabase.json уже есть, и это не контракт приложения');
    expect(t.contract()).toEqual({ rows: [] });
  });

  test('--mode: id копии рядом с контрактом рабочего приложения, без привязки отказ', async () => {
    const t = setup({ [`/apps/${COPY}`]: { id: COPY, name: 'Отчёты (staging)', version: 3 }, [`/apps/${COPY}/contract`]: FUNCTIONS });
    expect(await t.run(COPY, '--as', 'metabase', '--mode', 'staging')).toBe(1);
    expect(t.err()).toContain('Сначала привяжите рабочее приложение: npx pachca-app use <id> --as metabase');
    t.write('metabase', CONTRACT);
    expect(await t.run(COPY, '--as', 'metabase', '--mode', 'staging')).toBe(0);
    expect(t.contract()).toEqual({ ...CONTRACT, modes: { staging: COPY } });
  });

  test('--as без use это ошибка флагов', async () => {
    const t = setup();
    expect(await main(['logs', '--as', 'metabase'], t.io)).toBe(2);
    expect(t.err()).toContain('--as только для use <id>');
  });
});

describe('use <имя>', () => {
  test('контракт записан заново, id копий остались, видно, что изменилось', async () => {
    const t = setup({ [`/apps/${ID}`]: { id: ID, name: 'Отчёты', version: 15 }, [`/apps/${ID}/contract`]: [live('reports.sql', 'action', { args: O({ question: S, period: S }), returns: O({ rows: N }) }), FUNCTIONS[1]!] });
    t.write('metabase', { ...CONTRACT, modes: { staging: COPY } });
    expect(await t.run('metabase')).toBe(0);
    expect(t.contract()).toMatchObject({ id: ID, version: 15, modes: { staging: COPY } });
    expect(Object.keys(t.contract().functions)).toEqual(['reports.saved', 'reports.sql']);
    expect(t.err()).toContain('! reports.sql: args.period теперь обязателен\n');
    expect(t.err()).toContain('! reports.refresh: больше не открыта другим приложениям\n');
    expect(t.err()).not.toContain('! reports.saved');
  });

  test('неизвестное имя и id без --as: как привязать, без запросов', async () => {
    const t = setup();
    expect(await t.run('metabase')).toBe(2);
    expect(t.err()).toContain('Привязки metabase нет: npx pachca-app use <id> --as <имя>');
    expect(await t.run(ID)).toBe(2);
    expect(t.err()).toContain(`npx pachca-app use ${ID} --as <имя>`);
    expect(await t.run('constructor')).toBe(2);
    expect(t.routes()).toEqual([]);
  });

  test('без имени и привязок: подсказка', async () => {
    const t = setup();
    expect(await t.run()).toBe(0);
    expect(t.err()).toContain('Других приложений нет, привязать: npx pachca-app use <id> --as <имя>');
  });
});

const action = (apps: BuiltFunction['apps'], kind = 'action'): BuiltFunction => ({ kind, docs: 'x', apps });
/** Функции, которые приложение открывает сейчас. */
const verifyAll = async (t: ReturnType<typeof setup>) => {
  t.write('metabase', CONTRACT);
  return (await verifyContracts(t.io, 'production', BY_BOT, async () => api)).live.get('metabase')!;
};
const BY_USER = { 'report.build': action({ metabase: { user: ['reports.sql'] } }) };
const BY_BOT = { 'report.nightly': action({ metabase: { bot: ['reports.refresh', 'reports.saved'] } }, 'internalAction') };

describe('сверка контрактов в check и ship', () => {
  const verify = async (over: Record<string, Reply> = {}, functions: Record<string, BuiltFunction> = BY_USER, contract: object = CONTRACT, mode = 'production') => {
    const t = setup(over);
    t.write('metabase', contract);
    return { t, ...(await verifyContracts(t.io, mode, functions, async () => api)) };
  };
  const changed = (fn: string, more: Record<string, unknown>) => ({ [`/apps/${ID}/contract`]: FUNCTIONS.map((f) => (f.fn === fn ? { ...f, ...more } : f)) });

  test('без apps: ни сети, ни CLI Пачки, даже когда контракты в папке есть', async () => {
    const t = setup();
    t.write('metabase', CONTRACT);
    const never = async () => { throw new Error('CLI не нужен'); };
    expect(await verifyContracts(t.io, 'production', { 'a.b': action(undefined) }, never)).toEqual({ problems: [], skipped: [], live: new Map() });
    expect(t.execs).toEqual([]);
  });

  test('совместимо: один запрос с пределом 5 секунд, без повторов', async () => {
    const r = await verify();
    expect([r.problems, r.skipped]).toEqual([[], []]);
    expect(r.t.routes()).toEqual([`GET /apps/${ID}/contract`]);
    expect(r.t.execs[0]!.args).toEqual(expect.arrayContaining(['--timeout', '5', '--no-retry']));
  });

  test('функция изменилась, закрыта, ей нужны новые права', async () => {
    expect((await verify(changed('reports.sql', { args: O({ question: S, period: S }) }))).problems).toEqual([
      'metabase: функция reports.sql изменилась: args.period теперь обязателен. Выполните npx pachca-app use metabase и загрузите версию',
    ]);
    expect((await verify(changed('reports.sql', { callers: { ui: true, api: false } }))).problems).toEqual(['metabase: функции reports.sql нет среди открытых другим приложениям']);
    expect((await verify(changed('reports.sql', { scopes: ['chats:read', 'messages:read'] }))).problems).toEqual([]);
    // Меньше прав и правки функций, которые приложение не вызывает, не мешают
    expect((await verify(changed('reports.sql', { scopes: [] }))).problems).toEqual([]);
    expect((await verify(changed('reports.saved', { kind: 'mutation' }))).problems).toEqual([]);
  });

  test('функции понадобился только профиль сотрудника: сотруднику вызов открыт, боту нет', async () => {
    const profile = changed('reports.saved', { scopes: ['profile:read'] });
    expect((await verify(profile, { 'report.build': action({ metabase: { user: ['reports.saved'] } }) })).problems).toEqual([]);
    expect((await verify(profile, BY_BOT)).problems).toEqual(['metabase: reports.saved теперь работает от имени сотрудника, боту её не вызвать']);
  });

  test('функция от бота стала работать от имени сотрудника', async () => {
    expect((await verify(changed('reports.saved', { scopes: ['chats:read'] }), BY_BOT)).problems).toEqual(['metabase: reports.saved теперь работает от имени сотрудника, боту её не вызвать']);
  });

  test('приложения нет: проблема с именем и id, для копии id режима', async () => {
    expect((await verify({ [`/apps/${ID}/contract`]: { refuse: 404, code: 'not_found' } })).problems).toEqual([`metabase (${ID}): приложения нет в этом пространстве или у него нет версии`]);
    expect((await verify({}, BY_USER, { ...CONTRACT, modes: { staging: COPY } }, 'staging')).problems).toEqual([`metabase (${COPY}): приложения нет в этом пространстве или у него нет версии`]);
  });

  test('нет входа или прав: предупреждение, не проблема', async () => {
    const t = setup();
    t.write('metabase', CONTRACT);
    const r = await verifyContracts(t.io, 'production', BY_USER, async () => { throw new CliError('CLI Пачки не установлен'); });
    expect([r.problems, r.skipped.map(skippedText)]).toEqual([[], ['metabase: контракт не сверен, нужен вход владельца или администратора']]);
    for (const refuse of [401, 403]) {
      const one = await verify({ [`/apps/${ID}/contract`]: { refuse, code: 'not_authorized' } });
      expect([one.problems, one.skipped.map(skippedText)], String(refuse)).toEqual([[], ['metabase: контракт не сверен, нужен вход владельца или администратора']]);
    }
  });

  test('Пачка не ответила: предупреждение, а загрузка останавливается с кодом 8', async () => {
    for (const reply of ['offline', { refuse: 503, code: 'service_unavailable' }] as Reply[]) {
      const r = await verify({ [`/apps/${ID}/contract`]: reply });
      expect([r.problems, r.skipped.map(skippedText)]).toEqual([[], ['metabase: контракт не сверен, Пачка не ответила']]);
      const e = await requireContracts(r.t.io, api, 'production', BY_USER, () => {}, 'npx pachca-app ship').catch((x: unknown) => x);
      expect(e).toBeInstanceOf(CliError);
      expect(e).toMatchObject({ exitCode: 8 });
      expect((e as Error).message).toContain('metabase: контракт не сверен, Пачка не ответила. Повторите ту же команду: npx pachca-app ship');
    }
  });

  test('ship с несовместимым контрактом: код 3, проблемы под шагом', async () => {
    const t = setup(changed('reports.sql', { kind: 'job' }));
    t.write('metabase', CONTRACT);
    const log: string[] = [];
    const e = await requireContracts(t.io, api, 'production', BY_USER, (m) => void log.push(m), '').catch((x: unknown) => x);
    expect(e).toMatchObject({ exitCode: 3 });
    expect(log).toEqual(['metabase: функция reports.sql изменилась: вид был action, стал job. Выполните npx pachca-app use metabase и загрузите версию']);
  });

  test('копия без своего id вызовет рабочее приложение: предупреждение только у режима и только для используемых', () => {
    const t = setup();
    t.write('metabase', CONTRACT);
    t.write('crm', { ...CONTRACT, id: COPY });
    expect(modeWarnings(t.dir, 'production', BY_USER)).toEqual([]);
    expect(modeWarnings(t.dir, 'staging', BY_USER)).toEqual(['копия вызовет рабочее приложение metabase, id его копии записывает npx pachca-app use <id> --as metabase --mode staging']);
    t.write('metabase', { ...CONTRACT, modes: { staging: COPY } });
    expect(modeWarnings(t.dir, 'staging', BY_USER)).toEqual([]);
  });
});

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

  const warned = async (over: Record<string, Reply>, functions: Record<string, BuiltFunction>, own = true) => {
    const t = setup(over, { own });
    t.write('metabase', CONTRACT);
    const { live } = await verifyContracts(t.io, 'production', functions, async () => api);
    return botWarnings(t.io, api, { mode: 'production' }, functions, live);
  };

  test('бота нет в доступе: функции и команды с прежними правилами', async () => {
    const [w, ...rest] = await warned({}, BY_BOT);
    expect(rest).toEqual([]);
    expect(w).toContain(`боту ${BOT} не открыты reports.saved, reports.refresh (metabase), вызовы получат not_in_audience`);
    expect(w).toContain(`pachca apps update-access ${ID} --rules '[{"roles":["admin"]},{"users":[${BOT}]}]'`);
    expect(w).toContain(`pachca apps update-audience ${ID} analysts --rules`);
  });

  test('бот видит приложение, но не входит в аудиторию функции', async () => {
    const [w] = await warned({ [`/apps/${ID}/access`]: { rules: [{ users: [BOT] }] } }, BY_BOT);
    expect(w).toContain(`боту ${BOT} не открыта reports.refresh (metabase)`);
    expect(w).not.toContain('update-access');
  });

  test('функция от имени сотрудника доступа бота не требует', async () => {
    expect(await warned({}, BY_USER)).toEqual([]);
  });

  test('после первой загрузки: доступ не прочитать или своего приложения ещё нет, это предупреждение', async () => {
    expect(await warned({ [`/apps/${ID}/access`]: { refuse: 503, code: 'service_unavailable' } }, BY_BOT)).toEqual([expect.stringContaining('доступ бота к функциям других приложений не проверен')]);
    expect(await warned({}, BY_BOT, false)).toEqual(['создайте приложение и откройте доступ боту: npx pachca-app use покажет команду']);
  });

  /** Доступ бота перед загрузкой: `true` проверен, `false` проверят после неё, иначе отказ и строки под шагом. */
  const required = async (over: Record<string, Reply>, functions: Record<string, BuiltFunction> = BY_BOT, opts: { own?: boolean; app?: string } = {}) => {
    const t = setup(over, { own: opts.own });
    t.write('metabase', CONTRACT);
    const { live } = await verifyContracts(t.io, 'production', functions, async () => api);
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

test('проверяются все объявленные права подключения, включая неиспользуемые', async () => {
  const path = `/apps/${OWN}/bots`;
  const grants = { quiz: { scopes: ['messages:create', 'chats:read'] } };
  const bot = { name: 'quiz', active: true, scopes: ['messages:create'] };
  const verify = (item: typeof bot) => connectedBotProblems(setup({ [path]: [item] }).io, api, OWN, grants);
  expect((await verify(bot)).join()).toContain('chats:read');
  expect((await verify({ ...bot, active: false })).join()).toContain('не подключён');
  expect(await verify({ ...bot, scopes: grants.quiz.scopes })).toEqual([]);
  const unused = setup();
  expect(await connectedBotProblems(unused.io, api, OWN, {})).toEqual([]);
  expect(unused.routes()).toEqual([]);
});
