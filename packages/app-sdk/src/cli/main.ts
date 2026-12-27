import { parseArgs } from 'node:util';
import { BuildError, SDK_VERSION } from '../build/index.js';
import { TALL_CAP } from '../preview/views.js';
import { ApiError, call, resolveApi } from './api.js';
import { SETUP } from './setup.js';
import { audit } from './audit.js';
import { connector, edit, logs, pull, remove, runBuild, runCheck, secret, ship, type ShipOptions } from './commands.js';
import { reportFile } from './files.js';
import { CliError, EXIT, type Io } from './io.js';
import { preview } from './preview.js';
import { shipReport } from './report.js';
import { schedules } from './schedules.js';
import { exclusive } from './state.js';
import { noticeNewer, SdkOutdated, updateAndRerun } from './update.js';

const HELP = `pachca-app ${SDK_VERSION}: команды разработки приложения Пачки. Запускайте из папки приложения: npx pachca-app <команда>

  check                     типы, объявления функций, хосты, импорты, контракты других приложений
  build                     сборка в dist
  audit                     отчёт о приложении: кто запускает функции, что они вызывают и к чему обращаются, JSON в stdout
      --json <файл>         тот же JSON в файл
      --html <файл>         страница по этому JSON для человека, открывается без сети
  preview [снимок|/путь …]  экраны на этом компьютере: ответы функций из preview.ts, без запуска функций и публикации
      --shots               снимки PNG и отчёт в .preview вместо сервера, затем выход
      --view <виды>         panel, panel-dark, phone, phone-dark, window, window-dark,
                            у виджетов widget, widget-dark, widget-narrow, widget-narrow-dark, или all
                            (по умолчанию panel, panel-dark, phone, window, widget, widget-dark, widget-narrow)
      --tall                снимок во всю высоту прокрутки, до ${TALL_CAP} пикселей
      --port <порт>         порт сервера на 127.0.0.1 (по умолчанию первый свободный от 4178)
      --space-color <о,н,с> экраны в цвете пространства (оттенок, насыщенность, светлота),
                            например 155,0.15,0.56
  ship                      проверка, сборка, создание приложения (первый раз), предпросмотр и загрузка версии: до загрузки
                            видны права, запуски заданий, которые она завершит, и другие приложения, которые она затронет
      --name <название>     название нового приложения (по умолчанию pachca.name из package.json или имя папки)
      --approve-consent-screen <согласие>   человек подтвердил изменения прав, хостов и событий: значение печатает ship
      --force               загрузить поверх версии из другой папки (только по решению человека)
      --html <файл>         список, который ждёт согласия, одной страницей для человека
      --json                отчёт в JSON в stdout, без вопросов в терминале
  pull <папка> --app <id>   исходники текущей версии в новую папку, копию с --mode <режим>
  schedules [-n 5]          расписания: правило, исполнитель, что сейчас, последние запуски с шагами, задержки и причины пропусков
      --json                то же в JSON, все запуски, которые помнит платформа
  logs [-n 50] [-f]         журнал приложения на платформе, записи в stdout
  secret set|rm NAME        задать (скрытым вводом или из stdin) или удалить секрет приложения
  secret set NAME --basic   сохранить логин:пароль в Base64 для заголовка с prefix "Basic "
  secret list               имена секретов, каких не хватает, и ссылка на настройки приложения
  connector set|rm NAME     OAuth-клиент коннектора (вход в сервис от имени сотрудника): задать или удалить, секрет скрытым вводом
      --authorize-url <адрес> --token-url <адрес> --client-id <id>   вместо вопросов, секрет всё равно спрашивается или идёт из stdin
  connector list            коннекторы текущей версии, настроены ли они, и адрес возврата (redirect URI) для клиента в сервисе
  edit [--name] [--icon] [--listed|--no-listed]
                            название, иконка, показ в списке и поиске приложений (кто открывает, задаёт аудитория по умолчанию: pachca apps update-access)
  delete                    удалить приложение целиком, необратимо (только человек в терминале)

  --mode <режим>            сборка с .env.<режим> и отдельное приложение этого режима (по умолчанию production)
  --app <id>                другое приложение вместо приложения папки
  --profile <профиль>       профиль CLI Пачки
  PACHCA_API_URL            адрес API Пачки (по умолчанию https://api.pachca.com/api/shared/v1)
  PACHCA_APP_BROWSER        путь к браузеру для снимков, его пробуют первым: до Chrome, Edge, Chromium, Яндекс Браузера и Brave

  Коды выхода: 0 готово, 1 прочая ошибка, 2 неверная команда или флаги, 3 проверка, сборка или снимки нашли ошибку,
  4 нужно согласие человека на права, 5 SDK не подходит платформе, 6 платформа отклонила версию,
  7 приложение обновили из другой папки, 8 нет ответа от Пачки (повтор той же команды безопасен,
  кроме ship --force: он загрузит ещё одну версию)

${SETUP}
`;

const OPTIONS = {
  mode: { type: 'string' },
  app: { type: 'string' },
  name: { type: 'string' },
  icon: { type: 'string' },
  listed: { type: 'boolean' },
  'no-listed': { type: 'boolean' },
  'authorize-url': { type: 'string' },
  'token-url': { type: 'string' },
  'client-id': { type: 'string' },
  profile: { type: 'string' },
  n: { type: 'string', short: 'n' },
  follow: { type: 'boolean', short: 'f' },
  'approve-consent-screen': { type: 'string' },
  basic: { type: 'boolean' },
  force: { type: 'boolean' },
  html: { type: 'string' },
  json: { type: 'boolean' },
  shots: { type: 'boolean' },
  view: { type: 'string', multiple: true },
  tall: { type: 'boolean' },
  port: { type: 'string' },
  'space-color': { type: 'string' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;

export async function main(argv: string[], io: Io): Promise<number> {
  try {
    return await dispatch(argv, io);
  } catch (e) {
    const code = exitOf(e);
    if (code !== undefined) {
      io.err(`\n  ${(e as Error).message}\n`);
      return code;
    }
    if (e instanceof TypeError && 'code' in e && String(e.code).startsWith('ERR_PARSE_ARGS')) {
      io.err(`${e.message}\n\n${HELP}`);
      return EXIT.usage;
    }
    throw e;
  }
}

/** Код выхода отказа с понятным текстом. `undefined`: сбой самой команды, его показывает Node. */
function exitOf(e: unknown): number | undefined {
  if (e instanceof CliError) return e.exitCode;
  if (e instanceof BuildError) return EXIT.check;
  if (e instanceof ApiError) return e.lost || e.status >= 500 ? EXIT.network : EXIT.error;
  return undefined;
}

async function runShip(io: Io, auth: { profile?: string }, opts: ShipOptions, argv: string[], report = shipReport(opts.mode)): Promise<number> {
  const a = await resolveApi(io, auth);
  await call(io, a, 'GET', '/apps');
  try {
    return (await exclusive(io.cwd, () => ship(io, a, opts, report))) ? 0 : EXIT.consent;
  } catch (e) {
    if (e instanceof SdkOutdated) return updateAndRerun(io, e, argv);
    throw e;
  }
}

/** `ship --json`: те же загрузка, тексты в stderr и коды выхода, а в stdout один объект при любом исходе. Вопросов не задаёт. */
async function shipJson(io: Io, auth: { profile?: string }, opts: ShipOptions, argv: string[]): Promise<number> {
  const report = shipReport(opts.mode);
  try {
    report.exitCode = await runShip({ ...io, tty: false }, auth, opts, argv, report);
    return report.exitCode;
  } catch (e) {
    const { code, problems }: { code?: string; problems?: string[] } = e instanceof CliError ? e.details : e instanceof ApiError ? e : {};
    report.status = 'failed';
    report.exitCode = exitOf(e) ?? EXIT.error;
    report.error = { code: code ?? null, message: (e as Error).message, problems: problems ?? [] };
    throw e;
  } finally {
    io.out(`${JSON.stringify(report, null, 2)}\n`);
  }
}

/** Значение `-n`. */
function count(value: string | undefined, byDefault: number, what: string): number {
  const n = Number(value ?? byDefault);
  if (!Number.isInteger(n) || n < 1 || n > 200) throw new CliError(`-n: число ${what} от 1 до 200`, EXIT.usage);
  return n;
}

function modeFlag(mode = 'production'): string {
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(mode)) throw new CliError('--mode: латиница в нижнем регистре, цифры и -, например staging', EXIT.usage);
  return mode;
}

/** У `audit` свои флаги: `--json` здесь это файл, а не вид ответа. */
async function runAudit(argv: string[], io: Io): Promise<number> {
  const { mode, app, profile, html, help } = OPTIONS;
  const { values: f, positionals } = parseArgs({ args: argv, options: { mode, app, profile, html, help, json: { type: 'string' } }, allowPositionals: true, strict: true });
  if (f.help) {
    io.err(HELP);
    return 0;
  }
  if (positionals.length > 1) throw new CliError(`audit [--json <файл>] [--html <файл>], лишнее: ${positionals.slice(1).join(' ')}`, EXIT.usage);
  const opts = { mode: modeFlag(f.mode), app: f.app, profile: f.profile, json: f.json, html: f.html };
  await noticeNewer(io, SDK_VERSION);
  return (await exclusive(io.cwd, () => audit(io, opts))) ? 0 : EXIT.check;
}

async function dispatch(argv: string[], io: Io): Promise<number> {
  const { positionals: [cmd] } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: false });
  if (cmd === 'audit') return runAudit(argv, io);
  const { values: f, positionals: [, ...rest] } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  if (f.version) {
    io.out(`${SDK_VERSION}\n`);
    return 0;
  }
  if (f.help || !cmd) {
    io.err(HELP);
    return f.help ? 0 : EXIT.usage;
  }
  if (f.basic && (cmd !== 'secret' || rest[0] !== 'set')) throw new CliError('--basic только для secret set NAME', EXIT.usage);
  if (f.json && cmd !== 'ship' && cmd !== 'schedules') throw new CliError('--json только для ship, schedules и audit', EXIT.usage);
  if (f.html !== undefined && cmd !== 'ship') throw new CliError('--html только для ship и audit', EXIT.usage);
  if (f.html !== undefined) reportFile(io.cwd, f.html, 'html', 'consent.html');
  const mode = modeFlag(f.mode);
  const auth = { profile: f.profile };
  const t = { mode, app: f.app };

  if (cmd === 'check' || cmd === 'build' || cmd === 'preview' || cmd === 'ship') await noticeNewer(io, SDK_VERSION);
  switch (cmd) {
    case 'check':
      return (await exclusive(io.cwd, () => runCheck(io, mode, auth))) ? 0 : EXIT.check;
    case 'build':
      await exclusive(io.cwd, () => runBuild(io, mode, auth));
      return 0;
    case 'preview':
      try {
        return await preview(io, { ...auth, mode, targets: rest, shots: Boolean(f.shots), views: f.view, tall: Boolean(f.tall), port: f.port, spaceColor: f['space-color'] });
      } catch (e) {
        if (!(e instanceof CliError) || e.exitCode !== EXIT.usage) throw e;
        io.err(`${e.message}\n\n${HELP}`);
        return EXIT.usage;
      }
    case 'ship': {
      const opts = { ...t, name: f.name, approve: f['approve-consent-screen'], force: Boolean(f.force), json: f.json, html: f.html };
      return (f.json ? shipJson : runShip)(io, auth, opts, argv);
    }
    case 'pull': {
      if (!rest[0] || !f.app) throw new CliError('pull <новая папка> --app <id>', EXIT.usage);
      await pull(io, await resolveApi(io, auth), rest[0], f.app, f.mode);
      return 0;
    }
    case 'schedules':
      if (f.json && f.n !== undefined) throw new CliError('-n не нужен с --json: в JSON все запуски', EXIT.usage);
      await schedules(io, await resolveApi(io, auth), t, { n: count(f.n, 5, 'запусков'), json: Boolean(f.json) });
      return 0;
    case 'logs': {
      const n = count(f.n, 50, 'записей');
      await logs(io, await resolveApi(io, auth), t, { n, follow: Boolean(f.follow) });
      return 0;
    }
    case 'secret':
      await secret(io, await resolveApi(io, auth), t, rest[0], rest[1], f.basic);
      return 0;
    case 'connector':
      await connector(io, await resolveApi(io, auth), t, rest[0], rest[1], { authorizeUrl: f['authorize-url'], tokenUrl: f['token-url'], clientId: f['client-id'] });
      return 0;
    case 'edit': {
      if (f.listed && f['no-listed']) throw new CliError('edit: укажите что-то одно, --listed или --no-listed', EXIT.usage);
      const listed = f.listed ? true : f['no-listed'] ? false : undefined;
      await edit(io, await resolveApi(io, auth), t, { name: f.name, icon: f.icon, listed });
      return 0;
    }
    case 'delete':
      await remove(io, await resolveApi(io, auth), t);
      return 0;
    default:
      io.err(`Нет команды ${cmd}\n\n${HELP}`);
      return EXIT.usage;
  }
}
