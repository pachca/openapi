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
  /** Подключённые боты, которым не хватает прав для этой сборки: до их подключения загрузка не идёт, кроме первой. */
  bots: ShipBot[] | null;
  /** Предупреждения проверки, самой команды и платформы. */
  warnings: string[];
  /** Значение `--approve-consent-screen`, которое подтвердит этот список. */
  approve: string | null;
  /** Команда, которая загрузит эту сборку после согласия человека, а с `bots` после команд из него. */
  command: string | null;
  /** Записанная страница `--html`. Не записалась: null, а причина в `warnings`. */
  html: string | null;
  error: { code: string | null; message: string; problems: string[] } | null;
}

/** Бот из `bot()`, которого надо подключить: `bot` это кто подключён сейчас, `missing` права, которых не хватает. */
export interface ShipBot {
  name: string;
  bot: { id: number; name: string } | null;
  missing: string[];
  command: string;
}

export const shipReport = (mode: string): ShipReport => ({
  status: 'failed', exitCode: 1, mode, app: null, web: null, version: null,
  items: null, entries: null, diff: null, migrations: null, bots: null, warnings: [], approve: null, command: null, html: null, error: null,
});

export const KIND_TEXT: Record<AppEntryKind, string> = {
  query: 'запрос', mutation: 'мутация', action: 'действие', job: 'задание', webhook: 'вебхук', pachcaEvent: 'событие Пачки', widget: 'виджет',
};
const CALLER_TEXT: Record<string, string> = { ui: 'экран', api: 'API', webhook: 'вебхук' };
const FILES_TEXT: Record<string, string> = { read: 'чтение', write: 'запись' };
const RIGHTS_TEXT: [keyof AppEntryRights, string, (v: string) => string][] = [
  ['callers', 'запускает', (v) => (v.startsWith('event:') ? `событие ${v.slice(6)}` : CALLER_TEXT[v] ?? v)],
  ['audiences', 'аудитории', (v) => v],
  ['read', 'читает', (v) => v],
  ['write', 'пишет', (v) => v],
  ['files', 'файлы', (v) => FILES_TEXT[v] ?? v],
  ['bot', 'бот', (v) => v],
  ['user', 'от имени пользователя', (v) => v],
  ['as', 'подключённый бот', (v) => v.replace(':', ' ')],
  ['fetch', 'сеть', (v) => v],
  ['reaches', 'вызывает', (v) => v],
];

/** Права точки входа парами «что» и «к чему»: «читает», «tasks, notes». */
export const rightsRows = (r: AppEntryRights | undefined): [string, string][] =>
  RIGHTS_TEXT.filter(([k]) => r?.[k]?.length).map(([k, label, one]) => [label, r![k]!.map(one).join(', ')]);

// Изменения таблицы планировщика: defineSchema добавляет её сам, автору её показывать незачем
const SERVICE_CHANGE = /^(Таблица |Индекс )?_scheduled\b/;
export const ownChanges = (migrations: string[]) => migrations.filter((m) => !SERVICE_CHANGE.test(m));
