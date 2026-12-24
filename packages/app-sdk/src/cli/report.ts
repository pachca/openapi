import type { AppEntry, AppEntryDiff, AppEntryKind, AppEntryRights, AppPermissionItem } from '../generated/pachca.js';

/**
 * Отчёт `ship --json`: один объект в stdout при любом исходе. Все поля есть всегда, null значит, что ответа на это нет.
 * `items`, `entries`, `diff` и `migrations` называются и устроены как в ответе API на загрузку версии.
 */
export interface ShipReport {
  status: 'released' | 'consent_required' | 'failed';
  exitCode: number;
  mode: string;
  app: string | null;
  web: string | null;
  version: number | null;
  items: AppPermissionItem[] | null;
  entries: AppEntry[] | null;
  diff: AppEntryDiff[] | null;
  migrations: string[] | null;
  /** Предупреждения проверки, самой команды и платформы. */
  warnings: string[];
  /** Значение `--approve-consent-screen`, которое подтвердит этот список. */
  approve: string | null;
  /** Команда, которая загрузит эту сборку после согласия человека. */
  command: string | null;
  /** Записанная страница `--html`. Не записалась: null, а причина в `warnings`. */
  html: string | null;
  error: { code: string | null; message: string; problems: string[] } | null;
}

export const shipReport = (mode: string): ShipReport => ({
  status: 'failed', exitCode: 1, mode, app: null, web: null, version: null,
  items: null, entries: null, diff: null, migrations: null, warnings: [], approve: null, command: null, html: null, error: null,
});

export const KIND_TEXT: Record<AppEntryKind, string> = {
  query: 'запрос', mutation: 'мутация', action: 'действие', job: 'задание', webhook: 'вебхук', pachcaEvent: 'событие Пачки', widget: 'виджет',
};
const CALLER_TEXT: Record<string, string> = { ui: 'экран', api: 'API', webhook: 'вебхук', 'user-schedule': 'личное расписание' };
/** Кто запускает: `event:<тип>` событие Пачки, `schedule:<имя>` расписание из кода, `user-schedule` расписание сотрудника. */
const callerText = (v: string) =>
  v.startsWith('event:') ? `событие ${v.slice('event:'.length)}` : v.startsWith('schedule:') ? `расписание ${v.slice('schedule:'.length)}` : CALLER_TEXT[v] ?? v;
const FILES_TEXT: Record<string, string> = { read: 'чтение', write: 'запись' };
const RIGHTS_TEXT: [keyof AppEntryRights, string, (v: string) => string][] = [
  ['callers', 'запускает', callerText],
  ['audiences', 'аудитории', (v) => v],
  ['read', 'читает', (v) => v],
  ['write', 'пишет', (v) => v],
  ['files', 'файлы', (v) => FILES_TEXT[v] ?? v],
  ['bot', 'бот', (v) => v],
  ['user', 'от имени пользователя', (v) => v],
  ['apps', 'другие приложения', (v) => {
    const [app, side, fn] = v.split(':');
    return fn ? `${app} ${fn} ${side === 'user' ? 'от имени пользователя' : 'от бота'}` : v;
  }],
  ['fetch', 'сеть', (v) => v],
  ['reaches', 'вызывает', (v) => v],
];

/** Права точки входа парами «что» и «к чему»: «читает», «tasks, notes». */
export const rightsRows = (r: AppEntryRights | undefined): [string, string][] =>
  RIGHTS_TEXT.filter(([k]) => r?.[k]?.length).map(([k, label, one]) => [label, r![k]!.map(one).join(', ')]);

// Изменения таблиц заданий и расписаний: defineSchema добавляет их сам, автору их показывать незачем
const SERVICE_CHANGE = /^(Таблица |Индекс )?_(scheduled|schedules)\b/;
export const ownChanges = (migrations: string[]) => migrations.filter((m) => !SERVICE_CHANGE.test(m));
