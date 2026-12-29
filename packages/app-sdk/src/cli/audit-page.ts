// Отчёт `audit --html`: страница строится только из JSON отчёта, поэтому в ней ровно то же, что в нём.
import type { Audit, AuditActor, AuditEdge, AuditEntry, AuditExternal, AuditNode, AuditPath, AuditReverse, AuditRights } from './audit-report.js';
import { bytesText, timeText } from '../limits.js';
import { facts, mark, page, when } from './page.js';
import { KIND_TEXT, matchText } from './report.js';
import { durationText, esc, plural } from './text.js';

const ACTOR: Record<AuditActor, string> = { user: 'сотрудник', bot: 'бот приложения', other_bot: 'бот другого приложения' };
const SOURCE: Record<AuditEntry['sources'][number], string> = { ui: 'экран', api: 'внешний API и другие приложения', widget: 'виджет', webhook: 'вебхук', event: 'событие Пачки', cron: 'расписание из кода' };
const SIDE = { user: 'от сотрудника', bot: 'от бота' } as const;
const STATUS: Record<Audit['check']['status'], string> = { full: 'полная', partial: 'неполная', skipped: 'неполная, с Пачкой ничего не сверено' };
const UNKNOWN: Record<Audit['check']['unknown'][number]['reason'], string> = {
  target: 'цель перехода вычисляется',
  return: 'переход уходит в другой код, и вернётся ли он, не видно',
  helper: 'ctx передан функции без типа Ctx<…>, переходов в ней не видно',
  declaration: 'задание объявлено не прямо в файле server/, переходов не видно',
};
const ACCESS: Record<AuditExternal['access'], string> = { open: 'открыт боту', closed: 'закрыт боту', per_user: 'решается для каждого сотрудника при вызове', unchecked: 'не проверен' };
const REVERSE: Record<AuditReverse['kind'], string> = {
  table: 'Таблицы', files: 'Файлы', user: 'Права сотрудника', connector: 'Личные входы в сервисы', bot: 'Права бота приложения', linked_bot: 'Подключённые боты',
  host: 'Внешние хосты', app: 'Методы других приложений', job: 'Задания', schedules: 'Чтение расписаний',
};
const LIMIT: Record<Audit['limits']['items'][number]['key'], string> = {
  args_bytes: 'аргументы задания и вызова из другого приложения', result_bytes: 'результат функции', fetch_request_bytes: 'тело запроса ctx.fetch', fetch_response_bytes: 'тело ответа ctx.fetch',
  call_timeout_ms: 'время вызова функции', job_timeout_ms: 'время задания целиком', jobs_per_app: 'одновременных заданий', job_calls: 'вложенных вызовов в одном запуске', job_depth: 'глубина вложенных заданий',
};

const CSS = `main { max-width: 960px; }
nav { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 12px; }
a { color: inherit; text-underline-offset: 3px; }
:target { outline: 2px solid var(--new); outline-offset: 4px; border-radius: 6px; }
details details { margin-left: 16px; }
details li { font-size: 14px; }
.part:not(:first-of-type) { margin-top: 20px; }
.arrow { color: var(--muted); }
`;

const code = (text: string) => `<code>${esc(text)}</code>`;
/** Метод другого приложения или узел этого: `crm:orders.add`, `reports.build/save`. */
const isExternal = (id: string) => id.includes(':');
const link = (id: string) => `<a href="#${esc(isExternal(id) ? `x-${id}` : `n-${id}`)}">${code(isExternal(id) ? id.replace(':', '.') : id)}</a>`;
const list = (rows: readonly string[], empty: string) => (rows.length ? `<ul>\n${rows.map((r) => `<li>${r}</li>`).join('\n')}\n</ul>` : `<p class="hint">${empty}</p>`);
const codes = (values: readonly string[]) => values.map(code).join(', ');
const filled = (rows: readonly (readonly [string, string])[]) => facts(rows.filter(([, html]) => html));
const actors = (who: readonly AuditActor[]) => who.map((a) => ACTOR[a]).join(', ');
const connectors = (all: readonly { app: string | null; name: string; scopes: string[] }[]) =>
  all.map((c) => `${code(c.name)}${c.app === null ? '' : ` приложения ${code(c.app)}`}${c.scopes.length ? `, права ${codes(c.scopes)}` : ''}`).join('; ');

const rights = (r: AuditRights) => filled([
  ['читает таблицы', codes(r.read)],
  ['пишет в таблицы', codes(r.write)],
  ['файлы', r.files === null ? '' : r.files === 'write' ? 'чтение и запись' : 'чтение'],
  ['внешние хосты', codes(r.hosts)],
  ['права сотрудника', codes(r.user)],
  ['личные входы', connectors(r.connectors)],
  ['права бота приложения', codes(r.bot)],
  ['подключённые боты', r.bots.map((b) => `${code(b.name)}: ${codes(b.scopes)}`).join('; ')],
  ['другие приложения', r.apps.map((x) => `${link(`${x.app}:${x.fn}`)} ${SIDE[x.as]}`).join(', ')],
  ['читает расписания', r.schedules.list ? 'через <code>ctx.schedules.list</code>, правила того, от чьего имени работает функция' : ''],
  ['запускает от сотрудника', r.schedules.user.map(link).join(', ')],
  ['запускает от бота', r.schedules.bot.map(link).join(', ')],
]);

const kindText = (n: AuditNode) => `${KIND_TEXT[n.kind as keyof typeof KIND_TEXT] ?? n.kind}${n.type ? `, ${n.type}` : ''}`;

function entry(e: AuditEntry, node: AuditNode): string {
  const total = node.total!;
  const crons = e.crons.map((x) => `${esc(x.name)}: ${x.cron === null ? `каждые ${durationText(x.interval!)}` : `${code(x.cron)} в UTC`}`).join('; ');
  const open = e.sources.some((s) => s !== 'webhook' && s !== 'cron');
  return `${link(e.node)} <span class="kind">${esc(kindText(node))}</span>${node.docs ? `<p>${esc(node.docs)}</p>` : ''}${filled([
    ['приложение', esc(e.owner.name)],
    ['источник', e.sources.map((s) => SOURCE[s]).join(', ')],
    ['условие', e.event ? esc(matchText(e.event)) : ''],
    ['по расписанию', crons],
    ['аудитории', open ? codes(e.audiences) || 'все, кто видит приложение' : ''],
    ['исполнитель', actors(e.actors)],
    ['права сотрудника', codes(total.user)],
    ['личные входы', connectors(total.connectors)],
    ['запускает от сотрудника', total.schedules.user.map(link).join(', ')],
    ['запускает от бота', total.schedules.bot.map(link).join(', ')],
  ])}`;
}

const arrow = '<span class="arrow">→</span>';

function edge(e: AuditEdge): string {
  const note = { button: 'кнопка виджета, отдельный вызов', schedule: '', call: '', step: '', job: 'ждёт результата', app: e.as ? SIDE[e.as] : '' }[e.kind];
  const state = e.state === 'lost' ? mark('warn', 'не возвращён, перехода не будет') : e.state === 'unknown' ? mark('warn', 'из кода не видно') : '';
  return `${link(e.from)} ${arrow} ${e.to === null ? 'цель вычисляется' : link(e.to)}${[note && ` <span class="kind">${note}</span>`, state && ` ${state}`, e.at && ` <span class="kind">${esc(e.at)}</span>`].filter(Boolean).join('')}`;
}

function node(n: AuditNode, steps: readonly AuditNode[]): string {
  const inner = steps.map((s) => `<details id="n-${esc(s.id)}"><summary>Шаг ${code(s.step!)} <span class="kind">${esc(s.type ?? '')}</span></summary>${s.docs ? `<p>${esc(s.docs)}</p>` : ''}${rights(s.direct) || '<p class="hint">Своих прав нет.</p>'}</details>`).join('\n');
  const direct = rights(n.direct);
  const total = rights(n.total!);
  return `<details id="n-${esc(n.id)}"><summary>${code(n.id)} <span class="kind">${esc(kindText(n))}</span></summary>${n.docs ? `<p>${esc(n.docs)}</p>` : ''}${facts([['исполнитель', actors(n.actors) || 'ни один путь сюда не ведёт']])}
<p class="part">Сама${n.type ? ', до первого шага' : ''}</p>${direct || '<p class="hint">Прав нет.</p>'}
<p class="part">Вместе со всем, что вызывает</p>${total ? (total === direct ? '<p class="hint">То же самое.</p>' : total) : '<p class="hint">Прав нет.</p>'}
${inner}</details>`;
}

/** `anchor`: сюда ведут ссылки на метод. Метод с обеих сторон записан двумя строками, а адрес у него один. */
function external(x: AuditExternal, anchor: boolean): string {
  return `${anchor ? `<span id="x-${esc(`${x.app.name}:${x.fn}`)}"></span>` : ''}${code(`${x.app.name}.${x.fn}`)} <span class="kind">${SIDE[x.as]}</span>${filled([
    ['приложение', code(x.app.id)],
    ['требует прав сотрудника', x.as === 'user' ? codes(x.scopes) || 'нет' : ''],
    ['требует личных входов', x.as === 'user' ? connectors(x.connectors) || 'нет' : ''],
    ['доступ', x.access === 'closed' || x.access === 'unchecked' ? mark('warn', ACCESS[x.access]) : ACCESS[x.access]],
    ['контракт', x.contract === 'live' ? 'получен этой проверкой' : mark('warn', 'сохранённый, с Пачкой не сверен')],
    ['вызывают', x.by.map(link).join(', ')],
  ])}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function path(p: AuditPath, key: string, app: string, starters: ReadonlyMap<string, readonly AuditActor[]>): string {
  const hops = p.steps.map((s, i) => {
    const how = s.by === 'schedule' ? `расписание ${SIDE[s.as!]} ${arrow} ` : s.by === 'button' ? `кнопка ${arrow} ` : '';
    const name = `${how}${link(s.node)}${s.by === 'app' ? ` (.${s.as})` : ''}`;
    return i === 0 && p.repeat ? `… ${name} <span class="kind">(путь к нему выше)</span>` : name;
  });
  const start = p.repeat ? [] : [capital(actors(starters.get(p.steps[0]!.node) ?? [])), esc(app)];
  return [...start, ...hops, key].join(` ${arrow} `);
}

function reverse(r: AuditReverse, app: string, starters: ReadonlyMap<string, readonly AuditActor[]>): string {
  const mode = (m: string | null) => ({ read: 'читает', write: 'пишет', user: 'от сотрудника', bot: 'от бота', job: 'ждёт результата' })[m ?? ''] ?? (m === null ? '' : code(m));
  const key = r.kind === 'app' || r.kind === 'job' ? link(r.key) : r.kind === 'schedules' ? code('ctx.schedules.list') : code(r.kind === 'connector' ? r.key.replace(':', '.') : r.key);
  const by = r.by.map((x) => [link(x.node), x.via && `через ${link(x.via)}`, mode(x.mode)].filter(Boolean).join(' '));
  return `<details><summary>${key} <span class="kind">${plural(r.by.length, 'обращение', 'обращения', 'обращений')}</span></summary>
<p class="part">Кто обращается</p>${list(by, '')}
<p class="part">Пути от точек входа</p>${list(r.paths.map((p) => path(p, key, app, starters)), 'Ни один путь от точек входа сюда не ведёт.')}</details>`;
}

const section = (id: string, title: string, hint: string, body: string) => `<section id="${id}">
<h2>${title}</h2>
<p class="hint">${hint}</p>
${body}
</section>`;
const part = (title: string, body: string) => `<p class="part">${title}</p>\n${body}`;

export function auditPage(a: Audit): string {
  const nodes = new Map(a.nodes.map((n) => [n.id, n]));
  const starters = new Map(a.entries.map((e) => [e.node, e.actors]));
  const edges = (...kinds: AuditEdge['kind'][]) => a.edges.filter((e) => kinds.includes(e.kind));
  const botJobs = [
    ...a.entries.flatMap((e) => e.crons.map((x) => `${esc(x.name)} <span class="kind">расписание из кода ${code(x.key)}</span> ${arrow} ${link(e.node)}`)),
    ...edges('schedule').filter((e) => e.as === 'bot').map(edge),
  ];
  const { check, limits } = a;
  const value = { bytes: (n: number) => `${bytesText(n)} (${n} байт)`, ms: (n: number) => `${timeText(n)} (${n} мс)`, count: (n: number) => String(n) };
  const limitsAt = limits.receivedAt === null ? 'значения по умолчанию из SDK, у Пачки не получены' : `получены ${when(new Date(limits.receivedAt))}${limits.fresh ? '' : ', этой проверкой не обновлены'}`;
  const partial = check.status !== 'full';

  return page(`Аудит · ${a.app.name}`, `<header>
<p class="hint">Аудит приложения</p>
<h1>${esc(a.app.name)}</h1>
<p>Какие пути разрешены кодом и к чему они ведут. Что и от кого выполнялось на самом деле, показывает журнал приложения.</p>
${filled([
    ['приложение', a.app.id === null ? 'ещё не загружено' : code(a.app.id)],
    ['режим', a.app.mode === 'production' ? 'рабочее приложение' : `копия ${esc(a.app.mode)}`],
    ['составлен', when(new Date(a.createdAt))],
    ['сборка', `SDK ${esc(a.sdk)}, протокол ${a.protocol}`],
    ['проверка', `${check.ok ? mark('new', 'ошибок нет') : mark('gone', plural(check.problems.length, 'ошибка', 'ошибки', 'ошибок'))}${partial ? ` ${mark('warn', STATUS[check.status])}` : ''}`],
  ])}
<nav><a href="#entries">Точки входа</a><a href="#links">Связи</a><a href="#rights">Возможности</a><a href="#reverse">Обратный поиск</a><a href="#check">Проверка</a></nav>
</header>
${section('entries', 'Точки входа', 'Что запускают снаружи: кто, при каком условии и с какими правами.', list(a.entries.map((e) => entry(e, nodes.get(e.node)!)), 'Точек входа нет.'))}
${section('links', 'Связи', 'Кто кого вызывает. Вызовы, шаги и вложенные задания продолжают ту же работу, расписания начинают новую.', [
    part('Вызовы внутри приложения', list(edges('call', 'button').map(edge), 'Нет.')),
    part('Шаги и вложенные задания, продолжение того же запуска', list(edges('step', 'job').map(edge), 'Нет.')),
    part('Расписания от имени сотрудника', list(edges('schedule').filter((e) => e.as === 'user').map(edge), 'Нет.')),
    part('Самостоятельная работа бота', list(botJobs, 'Нет.')),
    part('Другие приложения', list(edges('app').map(edge), 'Нет.')),
  ].join('\n'))}
${section('rights', 'Возможности', 'К чему обращается каждая функция сама и вместе со всем, что вызывает. Работа, которую бот начинает по расписанию, считается отдельно, у её задания.', [
    filled([['хосты экрана', codes(a.app.browser)], ['устройства', codes(a.app.device)], ['аудитории', a.app.audiences.map((x) => `${code(x.key)} ${esc(x.name)}${x.docs ? `. ${esc(x.docs)}` : ''}`).join('; ')]]),
    ...a.nodes.filter((n) => n.step === null).map((n) => node(n, a.nodes.filter((s) => s.fn === n.fn && s.step !== null))),
    part('Методы других приложений', list(a.external.map((x, i) => external(x, a.external.findIndex((y) => y.app.name === x.app.name && y.fn === x.fn) === i)), 'Нет.')),
  ].join('\n'))}
${section('reverse', 'Обратный поиск', 'От права, таблицы, бота или задания к функциям, которым они нужны, и к точкам входа.', [...new Set(a.reverse.map((r) => r.kind))]
    .map((kind) => part(REVERSE[kind], a.reverse.filter((r) => r.kind === kind).map((r) => reverse(r, a.app.name, starters)).join('\n'))).join('\n') || '<p class="hint">Прав у приложения нет.</p>')}
${section('check', 'Проверка', `Проверка ${STATUS[check.status]}. Сведения о приложении взяты из его кода, о других приложениях, ботах и лимитах из ответов Пачки.`, [
    part('Чего проверить не удалось', list(check.reasons.map((r) => `${esc(r.text)}. Не сверено: ${esc(r.unchecked.join(', '))}. ${esc(r.who)}`), 'Всё сверено с Пачкой.')),
    part('Ошибки', list(check.problems.map(esc), 'Нет.')),
    part('Предупреждения', list(check.warnings.map(esc), 'Нет.')),
    part('Переходы, которых не видно из кода', list(check.unknown.map((u) => `${link(u.node)}: ${UNKNOWN[u.reason]}${u.at ? ` <span class="kind">${esc(u.at)}</span>` : ''}`), 'Нет.')),
    part('Время и аргументы, которые вычисляет код', list(check.dynamic.map(code), 'Нет.')),
    part('Подключения ботов', list(check.bots.map((b) => `${code(b.name)} ${b.connected === null ? mark('warn', 'не проверено') : !b.connected ? mark('gone', 'не подключён') : b.missing.length ? mark('gone', 'не хватает прав') : mark('new', 'подключён')}${filled([['права', codes(b.scopes)], ['не выданы', b.connected ? codes(b.missing) : ''], ['нужен', b.by.map(link).join(', ')]])}`), 'Нет.')),
    part(`Лимиты: ${esc(limitsAt)}`, `${limits.fresh ? '' : `<p>${mark('warn', 'проверка неполная')}</p>`}${list(limits.items.map((x) => `${code(x.key)} ${esc(LIMIT[x.key])}${filled([['предел', value[x.unit](x.value)], ['источник', x.source === 'company' ? 'задан этому пространству' : 'общий у платформы'], ['относится к', x.applies.map(link).join(', ') || 'ни к одной функции']])}`), 'Нет.')}`),
  ].join('\n'))}`, CSS);
}
