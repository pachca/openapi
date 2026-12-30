import { randomInt } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import type { BuiltApp } from '../app.js';
import { artifact, build, check, sources, TEMPLATE_DIR, TSCONFIGS, type Artifact } from '../build/index.js';
import type { PachcaApp, AppEntry, AppEntryDiff, AppEntryRights, AppLogEntry, AppPermissionItem, AppRelease, AppSecret, AppSource } from '../generated/pachca.js';
import { ApiError, call, DEFAULT_API, resolveApi, settingsUrl, type Api } from './api.js';
import { consentPage, type ConsentPage } from './consent-page.js';
import { reportFile, writeReport } from './files.js';
import { CliError, colors, confirm, EXIT, step, warn, type Io } from './io.js';
import { affectedText, KIND_TEXT, ownChanges, queueText, rightsRows, shipReport, type ConsumerImpact, type EntryMatch, type ShipReport } from './report.js';
import { appOf, forget, modeOf, saveState, target } from './state.js';
import { command, plural, quote, type Flags } from './text.js';
import { SdkOutdated } from './update.js';
import { botLinks, botProblems, contractLoader, limitsLoader, linkText, onlineCheck, reasonText, requireBotAccess } from './contracts.js';

interface Target {
  mode: string;
  app?: string;
}

/** Предупреждение `ship`: строкой в терминал и в отчёт `--json`, чтобы его увидел и тот, кто читает только stdout. */
const warnReport = (io: Io, report: ShipReport, text: string) => {
  report.warnings.push(text);
  warn(io, text);
};

/** Сколько мест с вычисляемыми значениями назвать, остальные числом. */
const SHOWN = 5;

const PROBLEM_TITLE = { access: 'Приложению не хватает доступа', binding: 'Не подключены боты' } as const;

export async function runCheck(io: Io, mode: string, auth: { profile?: string } = {}): Promise<boolean> {
  const c = colors(io);
  const online = onlineCheck(io, () => resolveApi(io, auth), { mode });
  const r = await check(io.cwd, { mode, loadContract: online.loadContract, loadLimits: online.loadLimits, details: true, log: (m) => warn(io, m) });
  if (r.ok && r.app) await online.checkBots(r.app.functions, r.app.bots);
  if (r.dynamic?.length) {
    const rest = r.dynamic.length - SHOWN;
    io.err(`  ${c.dim('·')} Часть времени и аргументов вычисляет код, их проверит платформа при исполнении: ${r.dynamic.slice(0, SHOWN).join(', ')}${rest > 0 ? ` и ещё ${rest}` : ''}\n`);
  }
  const result = online.result();
  const bound = result.bots?.filter((b) => b.connected) ?? [];
  if (bound.length) io.err(`  ${c.green('✔')} Подключены боты: ${bound.map(linkText).join('; ')}\n`);
  const partial = result.status !== 'full';
  const reasons = result.reasons.map((x) => `    ${reasonText(x, r.limits)}\n`).join('');
  if (r.ok && !result.problems.length) {
    io.err(`  ${c.green('✔')} Проверка прошла${partial ? `, но неполная:\n${reasons}` : '\n'}`);
    return true;
  }
  const missing = (['access', 'binding'] as const).flatMap((kind) => {
    const list = result.problems.filter((p) => p.kind === kind);
    return list.length ? [`${PROBLEM_TITLE[kind]}:\n${list.map((p) => (p.fix ? `${p.text}. ${p.fix}` : p.text)).join('\n')}`] : [];
  });
  io.err(`  ${c.red('✖')} Проверка не прошла:\n\n${[...(r.ok ? [] : [r.problems.join('\n')]), ...missing].join('\n\n')}\n${partial ? `\n  Проверка неполная:\n${reasons}` : ''}`);
  return false;
}

export async function runBuild(io: Io, mode: string, auth: { profile?: string } = {}): Promise<void> {
  const r = await build(io.cwd, { mode, loadContract: contractLoader(io, () => resolveApi(io, auth)).loadContract, log: (m) => io.err(`${m}\n`) });
  io.err(
    `  ${colors(io).green('✔')} Сборка ${relative(io.cwd, r.dist) || r.dist}: ${plural(r.functions, 'функция', 'функции', 'функций')}, ` +
      `${plural(r.tables, 'таблица', 'таблицы', 'таблиц')}, режим ${r.mode}\n`,
  );
}

/** Название приложения: из `--name`, `pachca.name` в package.json или имя папки. */
export function appName(dir: string, flag?: string): string {
  if (flag) return flag;
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { pachca?: { name?: string } };
    if (pkg.pachca?.name) return pkg.pachca.name;
  } catch {
  }
  return basename(dir);
}

export interface ShipOptions extends Target {
  name?: string;
  approve?: string;
  force: boolean;
  json?: boolean;
  html?: string;
}

// Пачка ждёт загрузку до 120 с: ответа ждём дольше, чтобы не принять долгую загрузку за обрыв
const UPLOAD_TIMEOUT = 150;

export async function ship(io: Io, a: Api, opts: ShipOptions, report = shipReport(opts.mode)): Promise<string | undefined> {
  const c = colors(io);
  const dir = io.cwd;
  const base = appName(dir, opts.name);
  const name = opts.mode === 'production' ? base : `${base} (${opts.mode})`;
  io.err(`\n  ${c.cyan('◆')} ${c.bold('pachca-app')} ${c.dim('·')} ${name}\n\n`);
  const warnings: string[] = [];
  const showWarnings = () => {
    for (const w of warnings.splice(0)) warnReport(io, report, w);
  };
  const { loadContract, live } = contractLoader(io, async () => a, true);
  const functions = await step(io, 'Проверка', async (log) => {
    const loadLimits = limitsLoader(io, async () => a, opts, (_, e) => {
      if (e instanceof Error) warnings.push(`Лимиты пространства не получены, действующие применит платформа: ${e.message}`);
      return undefined;
    });
    const r = await check(dir, { loadContract, loadLimits, mode: opts.mode, details: true, log: (m) => void warnings.push(m) });
    if (!r.ok) {
      for (const p of r.problems) log(p);
      throw new CliError('Проверка не прошла: исправьте ошибки выше и повторите', EXIT.check, { problems: r.problems });
    }
    return r.app?.functions ?? {};
  });
  showWarnings();
  const release = await step(
    io,
    'Сборка',
    async (log) => {
      await build(dir, { loadContract, mode: opts.mode, skipCheck: true, log: (m) => (warnings.push(m), log(m)) });
      return { ...artifact(dir), source: sources(dir) };
    },
    () => c.dim(opts.mode),
  );
  showWarnings();
  const known = target(dir, a.url, opts);
  const fresh = !known.id || Boolean(known.pending);
  const app = fresh
    ? await step(io, 'Приложение', () => create(io, a, name, opts, known.id), (id) => `${id} ${c.dim('(новое)')}`)
    : known.id!;
  if (!fresh) io.err(`  ${c.green('✔')} ${'Приложение'.padEnd(14)}${app}\n`);
  const web = a.url === DEFAULT_API ? `https://app.pachca.com/app/${encodeURIComponent(app)}` : undefined;
  Object.assign(report, { app, web: web ?? null } satisfies Partial<ShipReport>);
  await requireBotAccess(io, a, { ...opts, app }, functions, live, (m) => warn(io, m), command('ship', flagsOf(a, opts)));
  const links = await botLinks(io, a, app, release.app.bots as BuiltApp['bots'], functions);
  const unbound = botProblems(a, app, links);
  if (unbound.length) throw new CliError(unbound.join('\n'), EXIT.refused, { problems: unbound });
  if (links.length) section(io, '✔', 'Боты', links.map(linkText).join('; '));
  const released = await upload(io, a, app, name, release, opts, report);
  if (!released) return undefined;
  io.err(`\n  ${c.green('Готово')}${fresh ? ' · приложение создано' : ''} · версия ${released.version}\n  ${c.dim('id')}  ${app}${web ? `\n  ${c.dim('web')} ${web}` : ''}\n\n`);
  await noticeSecrets(io, a, app, opts, release.app.connections as BuiltApp['connections'], report);
  if (fresh && opts.mode === 'production') {
    io.err(`  Пока приложение открываете только вы, коллеги по ссылке увидят «Нет доступа к приложению». Открыть всем сотрудникам: ${c.bold(`pachca apps update-access ${app} --rules null`)}, выбранным: ${c.bold(`--rules '[{"users":[ID]}]'`)} (ещё tags, chats, roles). Показать в списке приложений: ${c.bold('npx pachca-app edit --listed')}\n\n`);
  }
  if (!opts.json) io.out(`${app}\n`);
  return app;
}

const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';
const newId = () => Array.from({ length: 12 }, () => ID_CHARS[randomInt(ID_CHARS.length)]).join('');

/** Id придумываем сами и записываем до запроса: если ответ потеряется, повтор уйдёт с тем же id и не создаст второе приложение. */
async function create(io: Io, a: Api, name: string, opts: ShipOptions, sent?: string): Promise<string> {
  const id = sent ?? newId();
  saveState(io.cwd, a.url, opts.mode, id, 0, true);
  let taken = false;
  const find = () => call<PachcaApp>(io, a, 'GET', `/apps/${id}`);
  try {
    await call<PachcaApp>(io, a, 'POST', '/apps', { name, id }).catch(async (e: unknown) => {
      if (!(e instanceof ApiError)) throw e;
      taken = e.code === 'taken' || e.code === 'already_exists';
      if (taken) return find();
      // 400 это и ответ на сбой внутри Пачки: о первой попытке он ничего не говорит, говорит само приложение
      if (!sent || (e.status !== 400 && e.status !== 422)) throw e;
      return find().catch((miss: unknown) => {
        if (miss instanceof ApiError && miss.status === 404) forget(io.cwd, a.url, id);
        throw e;
      });
    });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 0;
    if (sent && taken && (status === 403 || status === 404)) {
      throw new CliError(
        `${(e as ApiError).message}\n\nПриложение ${id} создано под другим входом CLI Пачки: загрузите с тем же входом (--profile). ` +
          'Если нужно новое приложение, удалите запись об этом id из .pachca-app.json',
      );
    }
    // Отказ во входе, оплате или частоте на повторе ничего не говорит о первой попытке: приложение могло создаться
    // 503 без потери ответа Пачка отдаёт до создания: платформа приложений у неё не настроена
    const refused = e instanceof CliError || (status >= 400 && status < 500) || (status === 503 && !(e as ApiError).lost);
    if (refused && !sent) forget(io.cwd, a.url, id);
    if (refused || !(e instanceof ApiError) || !(e.lost || status >= 500)) throw e;
    throw new CliError(
      `${e.message}\n\nОтвет на создание приложения не пришёл, оно могло создаться. Повторите ту же команду: ` +
        `${command('ship', flagsOf(a, opts))}. Второе приложение не появится, повтор уйдёт с тем же id`,
      EXIT.network,
    );
  }
  saveState(io.cwd, a.url, opts.mode, id, 0);
  return id;
}

const flagsOf = (a: Api, opts: ShipOptions): Flags => ({
  app: opts.app, mode: opts.mode, name: opts.name, approve: opts.approve, force: opts.force, profile: a.profile, json: opts.json, html: opts.html,
});

/**
 * Значение `--approve-consent-screen`: id приложения и хэш из отказа. Пачка считает хэш только по правам, у копии и рабочего
 * приложения он один, а согласие дано одному из них. Id есть и до первой загрузки: `create` записал его в папку.
 */
const approval = (app: string, hash: string) => `${app}:${hash}`;

/** Хэш для Пачки из согласия, данного этому приложению. Согласие другому приложению или без id не считается. */
const approvedHash = (app: string, approve: string) => (approve.startsWith(approval(app, '')) && approve.slice(app.length + 1)) || undefined;

const itemLine = (io: Io, i: AppPermissionItem) => {
  const c = colors(io);
  return `${i.removed ? c.dim('убрано ') : i.new ? c.cyan('НОВОЕ ') : ''}${i.text}${i.scope && i.kind !== 'net' ? c.dim(` (${i.scope})`) : ''}`;
};

/** Права точки входа одной строкой: «запускает экран · читает tasks · сеть api.crm.ru». */
const rightsText = (r: AppEntryRights | undefined, match?: EntryMatch) =>
  rightsRows(r, match).map(([label, value]) => `${label} ${value}`).join(' · ');

/** Точки входа сборки относительно текущей версии: новые целиком, изменённые разницей, убранные именем. */
function entryLines(io: Io, entries: AppEntry[], diff: AppEntryDiff[]): string[] {
  const c = colors(io);
  const kind = new Map(entries.map((e) => [e.fn, e.kind]));
  return diff.map((d) => {
    if (d.status === 'removed') return `${c.dim('−')} ${d.fn} ${c.dim('убрана')}`;
    if (d.status === 'added') {
      const k = kind.get(d.fn);
      return `${c.cyan('+')} ${d.fn}${k ? c.dim(` ${KIND_TEXT[k] ?? k}`) : ''}${d.added || d.match ? ` · ${rightsText(d.added, d.match)}` : ''}`;
    }
    const parts = [d.match && `${c.cyan('теперь')} ${rightsText(undefined, d.match)}`, d.added && `${c.cyan('добавлено')} ${rightsText(d.added)}`, d.removed && `${c.dim('убрано')} ${rightsText(d.removed)}`];
    return `${c.cyan('~')} ${d.fn} · ${parts.filter(Boolean).join(' · ')}`;
  });
}

const conflictText = (app: string, base: number, current: number | undefined, flags: Flags) =>
  `Приложение ${app} обновили${current ? ` до версии ${current}` : ''}, а эта папка сделана от ${base ? `версии ${base}` : 'пустого приложения'}. ` +
  `Скачайте текущую версию в новую папку (${command('pull ../<папка>', { app, mode: flags.mode, profile: flags.profile })}), ` +
  'перенесите туда свои изменения и загрузите оттуда. ' +
  'Загрузить поверх (--force) можно только по решению человека: чужие изменения пропадут';

const REFUSAL_FIX: Record<string, (ship: string) => string> = {
  protocol_unsupported: (ship) => `Соберите приложение на выпуске SDK: npm i @pachca/app-sdk@latest @pachca/app-react@latest, затем ${ship}. ` +
    'Если в тексте сказано, что платформа ещё не поддерживает протокол, дождитесь её обновления',
  manifest_invalid: (ship) => 'Исправьте объявления функций, browser.ts, подключения, коннекторы или apps.ts, проверьте npx pachca-app check и загрузите снова. ' +
    'Если check при этом проходит, правила на платформе новее SDK в папке. Обновите оба пакета ' +
    `(npm i @pachca/app-sdk@latest @pachca/app-react@latest), выполните npx pachca-app check и ${ship}`,
  artifact_invalid: () => 'Исправьте код приложения, проверьте npx pachca-app check и загрузите снова',
  migration_blocked: () => 'Данные приложения не подходят под новую схему, код тут ни при чём. Сначала загрузите версию, где поле необязательное ' +
    'или старого типа, приведите данные мутацией, затем загрузите новую схему: https://dev.pachca.com/guides/apps/migrations',
  quota_exceeded: () => 'Квота общая на всё пространство, какой не хватило, сказано выше. Новые вебхуки этой сборки в занятое не входят. ' +
    'Лишние вебхуки уберите из кода этого приложения. Убрать их из других приложений или удалить ненужные приложения и копии решает человек. ' +
    'Если лишнего нет, посмотрите в Пачке («Интеграции» → «Приложения», «Метрики и квоты»), не уменьшена ли квота, или напишите в поддержку Пачки',
};
// Отказы API до платформы: загрузка больше предела и права, которые приложениям не выдаются
const STATUS_FIX: Record<number, string> = {
  413: 'Уменьшите папку приложения, файлы загружаются в base64, это на треть больше их размера. Обычно место занимают картинки, шрифты, видео и тяжёлые зависимости',
  422: 'Исправьте то, что названо выше (обычно это объявления функций), проверьте npx pachca-app check и загрузите снова',
};

function refusal(e: ApiError, ship: string): CliError | undefined {
  const fix = (e.code && REFUSAL_FIX[e.code]?.(ship)) || STATUS_FIX[e.status];
  if (!fix) return undefined;
  const p = (e.payload ?? {}) as { problems?: string[]; accepted?: number[] };
  const problems = p.problems?.length ? p.problems : [e.text];
  const accepted = p.accepted?.length ? `\n  Платформа принимает протокол ${p.accepted.join(', ')}` : '';
  const text = `Загрузка отклонена (${e.code ?? e.status}), ничего не загружено:\n${problems.map((x) => `  · ${x}`).join('\n')}${accepted}\n\n${fix}`;
  return new CliError(text, e.code === 'protocol_unsupported' ? EXIT.sdk : EXIT.refused, { code: e.code, problems });
}

// Пачка и платформа кончают отказ советом без флагов запуска, а команду целиком печатаем сами
const withoutAdvice = (text: string) => text.replace(/\.?\s+(Обновите SDK в папке|Повторите загрузку той же сборкой)[\s\S]*$|\.$/, '');

function lostUpload(a: Api, e: ApiError, opts: ShipOptions): CliError {
  const same = command('ship', flagsOf(a, opts));
  const next = opts.force
    ? `С --force повтор загрузит ту же сборку ещё одной версией, поверх всего, что загрузили за это время. Сначала проверьте журнал, запись «загружена версия» ` +
      `значит, что загрузка дошла: ${command('logs', { app: opts.app, mode: opts.mode, profile: a.profile })}`
    : `Повторите ту же команду без изменений в папке: ${same}. Повтор той же сборки безопасен, платформа ответит той же версией`;
  return new CliError(`${withoutAdvice(e.message)}\n\nОтвет на загрузку не пришёл, версия могла уже стать текущей. ${next}`, EXIT.network);
}

/** Страница отчёта из `--html`. Не записалась: загрузке это не мешает, список прав есть и в терминале. */
function saveConsent(io: Io, report: ShipReport, to: string, page: ConsentPage): string | null {
  const c = colors(io);
  const file = reportFile(io.cwd, to, 'html', 'consent.html');
  try {
    writeReport(file, consentPage(page));
  } catch (e) {
    warnReport(io, report, `Отчёт не записан: ${(e as Error).message}`);
    return null;
  }
  io.err(`  ${c.green('✔')} ${'Отчёт'.padEnd(14)}${file}\n`);
  return file;
}

/** Ответ загрузки и предпросмотра. `affected` в snake_case, как в ответе API. */
type Release = Omit<AppRelease, 'affected'> & { affected: ConsumerImpact[] };
/** Что человек смотрит перед согласием. Приходит и в предпросмотре, и в отказе загрузки. */
type Consent = Pick<Release, 'hash' | 'items' | 'entries' | 'diff' | 'migrations' | 'queue' | 'affected'>;

/** Раздел отчёта о версии: `✔` ничего не меняет, `!` на это стоит посмотреть. */
function section(io: Io, mark: '✔' | '!', title: string, text: string, rows: string[] = []): void {
  const c = colors(io);
  io.err(`  ${mark === '✔' ? c.green(mark) : c.cyan(mark)} ${title.padEnd(14)}${text}\n`);
  for (const row of rows) io.err(`    ${row}\n`);
}

/** Что версия изменит, кроме кода и прав: база, ожидающие запуски заданий и вызовы из других приложений. Загрузке это не мешает. */
function showImpact(io: Io, { migrations, queue, affected }: Pick<Release, 'migrations' | 'queue' | 'affected'>): void {
  const c = colors(io);
  const rows = (list: string[]) => list.map((text) => `${c.dim('·')} ${text}`);
  const show = (title: string, text: string, list: string[]) => section(io, list.length ? '!' : '✔', title, list.length ? text : c.dim('без изменений'), rows(list));
  show('База', 'после загрузки:', migrations);
  show('Очередь', 'версия не подходит запускам, которые ждут:', queue.map(queueText));
  show('Потребители', 'версия затронет другие приложения:', affected.map(affectedText));
}

async function upload(
  io: Io, a: Api, app: string, name: string, release: Artifact & { source: Record<string, string> }, opts: ShipOptions, report: ShipReport,
): Promise<Release | undefined> {
  const c = colors(io);
  const dir = io.cwd;
  if (opts.approve !== undefined && !approvedHash(app, opts.approve)) {
    warnReport(io, report, `Согласие из --approve-consent-screen дано не приложению ${app}, для него оно не действует`);
    opts = { ...opts, approve: undefined };
  }
  const { version: base } = target(dir, a.url, { app, mode: opts.mode });
  const body = { ...release, base_version: base, force: opts.force };
  const same = command('ship', flagsOf(a, opts));
  const given = opts.approve && approvedHash(app, opts.approve);
  const post = async (label: string, how: { preview: true } | { approve?: string }, detail: (r: Release) => string, lost: (e: ApiError) => CliError) => {
    try {
      return await step(
        io,
        label,
        () => call<Release>(io, a, 'POST', `/apps/${encodeURIComponent(app)}/versions`, { ...body, ...how }, { timeout: UPLOAD_TIMEOUT }),
        detail,
        (e) => (e instanceof ApiError && e.code === 'consent_required' ? 'ждёт согласия на права' : undefined),
      );
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      // 503: платформа отказала до переключения версии и просит повторить
      if (e.code === 'release_failed' && e.status === 503) throw new CliError(`${withoutAdvice(e.text)}. Повторите ту же команду: ${same}`, EXIT.network, { code: e.code });
      if (e.code === 'release_failed') {
        throw new CliError(`${e.text}. Это сбой на стороне Пачки, повтор той же сборки обычно не помогает. ` +
          `Посмотрите журнал приложения (${command('logs', { app, mode: opts.mode, profile: a.profile })}) и напишите в поддержку Пачки, ` +
          `укажите приложение ${app} и время загрузки`, EXIT.error, { code: e.code });
      }
      if (e.lost) throw lost(e);
      if (e.code === 'version_conflict') {
        throw new CliError(conflictText(app, base, (e.payload as { version?: number } | undefined)?.version, flagsOf(a, opts)), EXIT.conflict, { code: e.code });
      }
      if (e.code === 'sdk_outdated') throw new SdkOutdated(withoutAdvice(e.text), EXIT.sdk, { code: e.code });
      throw refusal(e, same) ?? e;
    }
  };
  const send = (approve?: string) => post('Загрузка', { approve }, (r) => `версия ${r.version}`, (e) => lostUpload(a, e, opts));
  const showWarnings = (list: string[]) => {
    for (const w of list.filter((x) => !report.warnings.includes(x))) warnReport(io, report, w);
  };

  /** Показывает, что изменит сборка, и загружает её, если человек согласен. */
  const ask = async (consent: Consent): Promise<Release | undefined> => {
    const { items, entries, diff } = consent;
    const impact = { migrations: ownChanges(consent.migrations), queue: consent.queue, affected: consent.affected };
    const approve = approval(app, consent.hash);
    // --html в команду не переносим: повтор записал бы новый список поверх того, который видел человек
    const flags = { ...flagsOf(a, opts), approve, html: undefined };
    const approved = command('ship', flags);
    Object.assign(report, {
      status: 'consent_required', items, entries: entries ?? null, diff: diff ?? null, ...impact, approve, command: approved,
    } satisfies Partial<ShipReport>);
    const changed = items.some((i) => i.new || i.removed);
    // С --force папка может не знать о версии, которая у приложения уже есть. У первой версии всё добавлено и без пометок
    const first = !base && !changed && diff?.length === entries?.length && !diff?.some((d) => d.status !== 'added');
    const title = first ? '' : changed ? 'изменились, ' : 'прежние, изменилось другое, ';
    section(io, '!', 'Права', `${title}приложение сможет:`, items.map((i) => `${c.dim('·')} ${itemLine(io, i)}`));
    if (diff && entries) {
      const lines = entryLines(io, entries, diff);
      section(io, '!', 'Точки входа', lines.length ? (first ? 'кто и что запускает:' : 'изменились:') : c.dim('без изменений'), lines);
    }
    showImpact(io, impact);
    if (opts.html !== undefined) {
      const docs = Object.fromEntries(Object.entries(release.app.functions).map(([fn, f]) => [fn, f.docs]));
      // Страницу читает тот, кто знает приложение по названию в Пачке, а в папке оно может быть другим
      const live = await call<PachcaApp>(io, a, 'GET', `/apps/${encodeURIComponent(app)}`).catch(() => undefined);
      report.html = saveConsent(io, report, opts.html, {
        name: live?.name ?? name, app, mode: opts.mode, first, at: new Date(), items, entries, diff, ...impact, docs,
        command: command('ship', { ...flags, json: false }),
      });
    }
    if (await confirm(io, `\n  Подтвердить эти права и загрузить? [y/N] `)) return send(consent.hash);
    io.err(`\n  ${c.cyan('!')} Ничего не загружено. Покажите список человеку и после его согласия загрузите эту же сборку: ` +
      `${c.bold(approved)}\n` +
      `  ${c.dim(`Подтверждение относится только к приложению ${app} и к этим правам: у другого режима согласие своё, а если права в папке поменяются, Пачка снова попросит согласия`)}\n`);
    return undefined;
  };

  /**
   * Загружает с тем согласием, которое уже есть. Отказ `consent_required` приходит, когда предпросмотр не дал точек входа
   * или права текущей версии успели измениться после него. Подробный список тогда берём из отказа.
   */
  const sendGiven = async (plan: Release): Promise<Release | undefined> => {
    try {
      const released = await send(given);
      if (opts.html !== undefined) section(io, '✔', 'Отчёт', c.dim('не нужен, права подтверждены'));
      return released;
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== 'consent_required') throw e;
      const refused = e.payload as Partial<Consent> | undefined;
      if (!refused?.hash) {
        throw new CliError('Пачка просит согласия на права, но CLI Пачки не передал подробности отказа. Обновите CLI Пачки: ' +
          `npm i -g @pachca/cli@latest, затем повторите ${same}`, EXIT.error, { code: e.code });
      }
      return ask({ ...plan, entries: undefined, diff: undefined, ...refused });
    }
  };

  const plan = await post('Предпросмотр', { preview: true }, (r) => `станет версией ${r.version}`, (e) => new CliError(
    `${withoutAdvice(e.message)}\n\nПредпросмотр версии не пришёл, ничего не загружено. Повторите ту же команду: ${same}`, EXIT.network,
  ));
  if (plan.preview !== true) {
    throw new CliError(`Пачка не ответила предпросмотром и могла сразу загрузить версию. Проверьте журнал приложения, запись «загружена версия»: ` +
      `${command('logs', { app, mode: opts.mode, profile: a.profile })}`);
  }
  const { items, entries, diff, queue, affected } = plan;
  const impact = { migrations: ownChanges(plan.migrations), queue, affected };
  Object.assign(report, { items, entries: entries ?? null, diff: diff ?? null, ...impact } satisfies Partial<ShipReport>);
  showWarnings(plan.warnings);
  const asks = plan.approve !== undefined && plan.approve !== given;
  if (!asks) {
    const changed = items.filter((i) => i.new || i.removed);
    // У первой версии все права новые, и пометок в списке нет
    const shown = changed.length || base ? changed : items;
    section(io, '✔', 'Права', plan.approve ? c.dim('подтверждены') : shown.length ? '' : c.dim('без изменений'), shown.map((i) => `${c.dim('·')} ${itemLine(io, i)}`));
    showImpact(io, impact);
  }

  const released = asks && entries && diff ? await ask(plan) : await sendGiven(plan);
  if (!released) return undefined;
  saveState(dir, a.url, opts.mode, app, released.version);
  const migrations = ownChanges(released.migrations);
  // Изменения базы показаны до загрузки. Второй раз их печатаем, только если применились другие
  if (migrations.join('\n') !== report.migrations?.join('\n')) {
    section(io, '✔', 'База', migrations.length ? '' : c.dim('без изменений'), migrations.map((m) => `${c.dim('·')} ${m}`));
  }
  Object.assign(report, {
    status: 'released', version: released.version, items: released.items, migrations, queue: released.queue, affected: released.affected,
  } satisfies Partial<ShipReport>);
  showWarnings(released.warnings);
  return released;
}

export async function pull(io: Io, a: Api, into: string, app: string, asked?: string): Promise<void> {
  const dir = resolve(io.cwd, into);
  const mode = asked ?? modeOf(io.cwd, a.url, app) ?? 'production';
  if (existsSync(dir) && !statSync(dir).isDirectory()) throw new CliError(`${into} это файл, скачайте в новую папку`);
  if (existsSync(dir) && readdirSync(dir).length) throw new CliError(`Папка ${into} не пустая, скачайте в новую`);
  const src = await call<AppSource>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/source`);
  const names = Object.keys(src.files);
  if (!names.length) throw new CliError(`У версии ${src.version} приложения ${app} нет исходников`);
  for (const [rel, b64] of Object.entries(src.files)) {
    const p = resolve(dir, rel);
    if (!p.startsWith(dir + sep)) throw new CliError(`Недопустимый путь в исходниках: ${rel}`);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, Buffer.from(b64, 'base64'));
  }
  for (const f of TSCONFIGS) {
    if (!existsSync(join(dir, f)) && existsSync(dirname(join(dir, f)))) copyFileSync(join(TEMPLATE_DIR, f), join(dir, f));
  }
  saveState(dir, a.url, mode, app, src.version);
  io.err(`  Версия ${src.version}, ${plural(names.length, 'файл', 'файла', 'файлов')} в ${relative(io.cwd, dir) || '.'}. Дальше: cd ${quote(into)} && npm install\n`);
  io.err(
    mode === 'production'
      ? '  Приложение записано рабочим (режим production). Копию скачивают по её id: --app <id копии> --mode <режим>\n'
      : `  Приложение записано копией режима ${mode}: загружайте её ${command('ship', { mode, profile: a.profile })}\n`,
  );
}

const KIND_LABEL: Record<string, string> = { function: 'функция', fetch: 'сеть', pachca: 'Пачка', webhook: 'вебхук', csp: 'фронт', event: 'событие', platform: 'платформа', api: 'API', access: 'доступ', widget: 'виджет', schedule: 'расписание' };

/** Запись журнала как в ответе API, в snake_case: сгенерированный `AppLogEntry` в camelCase. */
interface LogRow extends Pick<AppLogEntry, 'time' | 'kind' | 'text' | 'allowed' | 'reason' | 'actor' | 'via' | 'initiator'> {
  actor_name?: string;
  via_name?: string;
  initiator_name?: string;
}

/** Чьи права проверены, через какое приложение пришёл вызов и с чьего действия всё началось. */
function whoOf(e: LogRow): string {
  const actor = e.actor_name ?? e.actor;
  const initiator = e.initiator_name ?? e.initiator;
  return [
    actor && `исполнитель ${actor}`,
    e.via && `через ${e.via_name ?? e.via}`,
    initiator && initiator !== actor && `начал ${initiator}`,
  ].filter(Boolean).join(', ');
}

export async function logs(io: Io, a: Api, t: Target, opts: { n: number; follow: boolean }): Promise<void> {
  const c = colors(io);
  const o = colors(io, io.outTty);
  const app = appOf(io.cwd, a, t);
  const seen = new Set<string>();
  const key = (e: LogRow) => `${e.time}|${e.kind}|${e.text}`;
  const show = async (n: number) => {
    const rows = await call<LogRow[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/logs?n=${n}`);
    for (const e of rows.reverse()) {
      if (seen.has(key(e))) continue;
      seen.add(key(e));
      const time = new Date(e.time).toLocaleTimeString('ru-RU', { hour12: false });
      const mark = e.kind === 'platform' ? o.cyan('!') : e.allowed ? o.green('✔') : o.red('✖');
      const reason = e.reason ? o.dim(`  ${e.reason.replace(/\s+/g, ' ')}`) : '';
      const who = whoOf(e);
      io.out(`  ${o.dim(time)} ${mark} ${o.cyan((KIND_LABEL[e.kind] ?? e.kind).padEnd(10))} ${e.text}${reason}${who && o.dim(`  [${who}]`)}\n`);
    }
    return rows.length;
  };
  io.err(`\n  ${c.cyan('◆')} ${c.bold('pachca-app logs')} ${c.dim('·')} ${app}\n\n`);
  if ((await show(opts.n)) === 0) io.err(`  ${c.dim('Записей нет: журнал хранится в памяти платформы, после её перезапуска он пуст')}\n`);
  while (opts.follow) {
    await io.sleep(2000);
    await show(200);
  }
}

const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;

/** Где секрет задают без команды. Своего адреса у вкладки нет, ссылка открывает настройки приложения. */
const secretsTab = (a: Api, app: string) => {
  const url = settingsUrl(a, app);
  return url && `в настройках приложения, вкладка «Секреты»: ${url}`;
};

/** После загрузки: каких секретов версии не хватает. Версия уже текущая, поэтому список ждём недолго, а его отказ команду не роняет. */
export async function noticeSecrets(
  io: Io, a: Api, app: string, t: Target, connections: BuiltApp['connections'] = {}, report = shipReport(t.mode),
): Promise<void> {
  const list = await call<AppSecret[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/secrets`, undefined, { timeout: 10, retry: false }).catch(() => undefined);
  const unset = (list ?? []).filter((s) => s.declared && !s.set).map((s) => s.name);
  if (!unset.length) return;
  // Для Basic вводят логин:пароль, в Base64 пару кодирует команда с --basic: без флага сервис получил бы её как есть
  const basic = new Set(Object.values(connections).flatMap((c) => [c, ...(c.headers ?? [])]).filter((k) => k.prefix === 'Basic ').map((k) => k.secret));
  const flags = { app: t.app, mode: t.mode, profile: a.profile };
  const set = unset.map((name) => `\n    ${colors(io).bold(command(`secret set ${name}${basic.has(name) ? ' --basic' : ''}`, flags))}`);
  const tab = secretsTab(a, app);
  warnReport(io, report, `Не заданы секреты: ${unset.join(', ')}. Без них запросы к сервисам не пройдут, а вебхуки не примут запросы. Задать:` +
    `${set.join('')}${tab ? `\n    или ${tab}` : ''}`);
  io.err('\n');
}

export async function secret(io: Io, a: Api, t: Target, sub: string | undefined, name: string | undefined, basic = false): Promise<void> {
  if (sub !== 'set' && sub !== 'rm' && sub !== 'list') throw new CliError('secret: set NAME, list или rm NAME', EXIT.usage);
  if (sub !== 'list' && !(name && SECRET_NAME.test(name))) throw new CliError('Имя секрета: заглавные латинские буквы, цифры и _, например CRM_KEY', EXIT.usage);
  const app = appOf(io.cwd, a, t);
  const base = `/apps/${encodeURIComponent(app)}/secrets`;
  const tab = secretsTab(a, app);
  if (sub === 'list') {
    const list = await call<AppSecret[]>(io, a, 'GET', base);
    for (const s of list) {
      const note = !s.set ? 'не задан' : !s.declared ? 'не объявлен в текущей версии' : '';
      io.out(`${s.name}${note ? `\t${note}` : ''}\n`);
    }
    const url = settingsUrl(a, app);
    if (!list.length) io.err(`  Секретов нет${url ? `. Настройки приложения: ${url}` : ''}\n`);
    else if (tab) io.err(`  Задать или удалить секрет можно и ${tab}\n`);
    return;
  }
  if (sub === 'rm') {
    await call(io, a, 'DELETE', `${base}/${name}`);
    io.err(`  Секрет ${name} удалён\n`);
    return;
  }
  const prompt = basic ? `  Логин:пароль для ${name}: ` : `  Значение ${name}: `;
  let value = await io.ask(prompt, { hidden: true, preserveWhitespace: basic });
  if (!value) throw new CliError(`Значение пустое${tab ? `. Ввести его можно и ${tab}` : ''}`);
  if (basic) {
    if (!/^[^:\r\n]+:[^\r\n]+$/.test(value)) throw new CliError('Введите логин:пароль одной строкой');
    value = Buffer.from(value, 'utf8').toString('base64');
  }
  await call(io, a, 'PUT', `${base}/${name}`, { value });
  io.err(`  Секрет ${name} сохранён. Ключ подключения платформа сама добавит в запросы к его хосту, в коде его не пишите\n`);
  if (tab) io.err(`  Посмотреть все секреты можно ${tab}\n`);
}

const CONNECTOR_NAME = /^[a-z][a-z0-9-]{0,31}$/;

/**
 * Коннектор приложения из `GET /apps/{id}/connectors`: объявлен в текущей версии (`connectors` в app.json), `configured`
 * значит, что администратор задал OAuth-клиент. Поля как в ответе API, в snake_case: сгенерированный `AppConnector` в camelCase.
 */
interface AppConnector {
  name: string;
  hosts: string[];
  scopes: string[];
  configured: boolean;
  enabled: boolean;
  redirect_uri: string;
}

export interface ConnectorFlags {
  authorizeUrl?: string;
  tokenUrl?: string;
  clientId?: string;
}

/**
 * Настройки OAuth-клиента коннектора. Они общие для компании: коннектор с этим именем у всех её приложений входит через
 * один клиент. Секрет платформа хранит зашифрованным и никому не отдаёт.
 */
export async function connector(io: Io, a: Api, t: Target, sub: string | undefined, name: string | undefined, flags: ConnectorFlags): Promise<void> {
  if (sub !== 'set' && sub !== 'rm' && sub !== 'list') throw new CliError('connector: list, set ИМЯ или rm ИМЯ', EXIT.usage);
  if (sub !== 'list' && !(name && CONNECTOR_NAME.test(name))) {
    throw new CliError('Имя коннектора: строчные латинские буквы, цифры и -, как в connector({ name }), например sentry', EXIT.usage);
  }
  const base = `/apps/${encodeURIComponent(appOf(io.cwd, a, t))}/connectors`;
  if (sub === 'list') {
    const list = (await call<AppConnector[]>(io, a, 'GET', base)) ?? [];
    const redirect = list.find((c) => c.redirect_uri)?.redirect_uri;
    for (const c of list) {
      const note = !c.enabled ? 'вход выключен: у платформы не задан публичный адрес' : c.configured ? 'настроен' : 'не настроен';
      io.out(`${c.name}\t${note}\t${c.hosts.join(',')}${c.scopes.length ? `\t${c.scopes.join(' ')}` : ''}\n`);
    }
    if (!list.length) io.err('  В текущей версии нет коннекторов\n');
    else if (redirect) io.err(`  Адрес возврата для OAuth-клиента в сервисе (redirect URI): ${redirect}\n`);
    return;
  }
  if (sub === 'rm') {
    await call(io, a, 'DELETE', `${base}/${name}`);
    io.err(`  Настройки коннектора ${name} удалены, сотрудники больше не смогут войти через него\n`);
    return;
  }
  const field = async (value: string | undefined, prompt: string) => (value ?? (await io.ask(`  ${prompt}: `))).trim();
  const authorize_url = await field(flags.authorizeUrl, 'Адрес входа сервиса (authorize URL)');
  const token_url = await field(flags.tokenUrl, 'Адрес обмена кода на токен (token URL)');
  const client_id = await field(flags.clientId, 'Client ID');
  const client_secret = await io.ask('  Client Secret: ', { hidden: true });
  if (!authorize_url || !token_url || !client_id || !client_secret) throw new CliError('Нужны все четыре значения: authorize URL, token URL, client ID и client secret');
  await call(io, a, 'PUT', `${base}/${name}`, { authorize_url, token_url, client_id, client_secret });
  io.err(`  Коннектор ${name} настроен. Сотрудники входят из приложения, токены у платформы, в коде их нет\n`);
}

export async function edit(io: Io, a: Api, t: Target, patch: { name?: string; icon?: string; listed?: boolean }): Promise<void> {
  if (patch.name === undefined && patch.icon === undefined && patch.listed === undefined) {
    throw new CliError('edit: укажите --name, --icon, --listed или --no-listed', EXIT.usage);
  }
  const app = appOf(io.cwd, a, t);
  const r = await call<PachcaApp>(io, a, 'PUT', `/apps/${encodeURIComponent(app)}`, patch);
  io.err(`  ${[r.icon, r.name].filter(Boolean).join(' ')}, ${r.listed ? 'в списке приложений' : 'не в списке приложений'}\n`);
}

export async function remove(io: Io, a: Api, t: Target): Promise<void> {
  const app = appOf(io.cwd, a, t);
  if (!io.tty) {
    throw new CliError(
      `Удаление приложения ${app} необратимо, его подтверждает человек в своём терминале: ${command('delete', { app: t.app, mode: t.mode, profile: a.profile })}. ` +
        'Агент эту команду не выполняет, а только предлагает',
    );
  }
  const c = colors(io);
  io.err(`\n  ${c.red('!')} Удалить приложение ${c.bold(app)} целиком: версии, базу, файлы, секреты и бота. Вернуть нельзя.\n`);
  const typed = (await io.ask(`  Чтобы удалить, введите id приложения: `)).trim();
  if (typed !== app) throw new CliError('Удаление отменено: id не совпал');
  try {
    await call(io, a, 'DELETE', `/apps/${encodeURIComponent(app)}`);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    io.err(`\n  ${c.cyan('!')} Приложения ${app} под этим входом нет: оно уже удалено или создано в другом пространстве.\n`);
    if (!(await confirm(io, '  Оно удалено, стереть его запись из папки? [y/N] '))) throw e;
  }
  forget(io.cwd, a.url, app);
  io.err(`  Приложение ${app} удалено\n`);
}
