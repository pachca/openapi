import { parseArgs } from 'node:util';
import { BuildError, SDK_VERSION } from '../build/index.js';
import { TALL_CAP } from '../preview/views.js';
import { ApiError, call, resolveApi } from './api.js';
import { SETUP } from './setup.js';
import { connector, edit, logs, pull, remove, runBuild, runCheck, secret, ship } from './commands.js';
import { CliError, EXIT, type Io } from './io.js';
import { preview } from './preview.js';
import { exclusive } from './state.js';
import { noticeNewer, SdkOutdated, updateAndRerun } from './update.js';
import { use } from './use.js';

const HELP = `pachca-app ${SDK_VERSION}: команды разработки приложения Пачки. Запускайте из папки приложения: npx pachca-app <команда>

  check                     типы, объявления функций, хосты, импорты, контракты других приложений
  build                     сборка в dist
  preview [снимок|/путь …]  экраны на этом компьютере: ответы функций из preview.ts, функции и Пачка не участвуют
      --shots               снимки PNG и отчёт в .preview вместо сервера, затем выход
      --view <виды>         panel, panel-dark, phone, phone-dark, window, window-dark,
                            у виджетов widget, widget-dark, widget-narrow, widget-narrow-dark, или all
                            (по умолчанию panel, panel-dark, phone, window, widget, widget-dark, widget-narrow)
      --tall                снимок во всю высоту прокрутки, до ${TALL_CAP} пикселей
      --port <порт>         порт сервера на 127.0.0.1 (по умолчанию первый свободный от 4178)
      --space-color <о,н,с> экраны в цвете пространства (оттенок, насыщенность, светлота),
                            например 155,0.15,0.56
  ship                      проверка, сборка, создание приложения (первый раз) и загрузка версии
      --name <название>     название нового приложения (по умолчанию pachca.name из package.json или имя папки)
      --approve-consent-screen <хэш>   человек подтвердил изменения прав, хостов и событий (хэш из отказа ship)
      --force               загрузить поверх версии из другой папки (только по решению человека)
  use <id> --as <имя>       другое приложение пространства: контракт его функций в apps/<имя>.json, id копии с --mode <режим>
  use [имя]                 обновить контракт; без имени привязки, расхождения и команды, которые откроют функции боту
  pull <папка> --app <id>   исходники текущей версии в новую папку, копию с --mode <режим>
  logs [-n 50] [-f]         журнал приложения на платформе, записи в stdout
  secret set|rm NAME        задать (скрытым вводом или из stdin) или удалить секрет приложения
  secret set NAME --basic   сохранить логин:пароль в Base64 для заголовка с prefix "Basic "
  secret list               имена секретов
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
  as: { type: 'string' },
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
    if (e instanceof CliError || e instanceof ApiError || e instanceof BuildError) {
      io.err(`\n  ${e.message}\n`);
      if (e instanceof CliError) return e.exitCode;
      if (e instanceof BuildError) return EXIT.check;
      return e.lost || e.status >= 500 ? EXIT.network : EXIT.error;
    }
    if (e instanceof TypeError && 'code' in e && String(e.code).startsWith('ERR_PARSE_ARGS')) {
      io.err(`${e.message}\n\n${HELP}`);
      return EXIT.usage;
    }
    throw e;
  }
}

async function dispatch(argv: string[], io: Io): Promise<number> {
  const { values: f, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  const [cmd, ...rest] = positionals;
  if (f.version) {
    io.out(`${SDK_VERSION}\n`);
    return 0;
  }
  if (f.help || !cmd) {
    io.err(HELP);
    return f.help ? 0 : EXIT.usage;
  }
  if (f.as !== undefined && cmd !== 'use') throw new CliError('--as только для use <id>', EXIT.usage);
  if (f.basic && (cmd !== 'secret' || rest[0] !== 'set')) throw new CliError('--basic только для secret set NAME', EXIT.usage);
  const mode = f.mode ?? 'production';
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(mode)) throw new CliError('--mode: латиница в нижнем регистре, цифры и -, например staging', EXIT.usage);
  const auth = { profile: f.profile };
  const t = { mode, app: f.app };

  if (cmd === 'check' || cmd === 'build' || cmd === 'preview' || cmd === 'ship') await noticeNewer(io, SDK_VERSION);
  switch (cmd) {
    case 'check':
      return (await exclusive(io.cwd, () => runCheck(io, mode, auth))) ? 0 : EXIT.check;
    case 'build':
      await exclusive(io.cwd, () => runBuild(io, mode));
      return 0;
    case 'preview':
      try {
        return await preview(io, { mode, targets: rest, shots: Boolean(f.shots), views: f.view, tall: Boolean(f.tall), port: f.port, spaceColor: f['space-color'] });
      } catch (e) {
        if (!(e instanceof CliError) || e.exitCode !== EXIT.usage) throw e;
        io.err(`${e.message}\n\n${HELP}`);
        return EXIT.usage;
      }
    case 'ship': {
      const a = await resolveApi(io, auth);
      await call(io, a, 'GET', '/apps');
      try {
        const opts = { ...t, name: f.name, approve: f['approve-consent-screen'], force: Boolean(f.force) };
        return (await exclusive(io.cwd, () => ship(io, a, opts))) ? 0 : EXIT.consent;
      } catch (e) {
        if (e instanceof SdkOutdated) return updateAndRerun(io, e, argv);
        throw e;
      }
    }
    case 'use':
      if (rest.length > 1) throw new CliError('use <id> --as <имя>, use <имя> или use', EXIT.usage);
      return exclusive(io.cwd, () => use(io, auth, mode, rest[0], f.as));
    case 'pull': {
      if (!rest[0] || !f.app) throw new CliError('pull <новая папка> --app <id>', EXIT.usage);
      await pull(io, await resolveApi(io, auth), rest[0], f.app, f.mode);
      return 0;
    }
    case 'logs': {
      const n = Number(f.n ?? 50);
      if (!Number.isInteger(n) || n < 1 || n > 200) throw new CliError('-n: число записей от 1 до 200', EXIT.usage);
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
