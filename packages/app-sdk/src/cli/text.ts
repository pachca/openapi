export interface Flags {
  app?: string;
  mode?: string;
  name?: string;
  approve?: string;
  force?: boolean;
  profile?: string;
  json?: boolean;
  html?: string;
}

export function quote(value: string, platform: string = process.platform): string {
  // «=» в начале слова zsh раскрывает как путь к команде
  if (/^(?!=)[\p{L}\p{N}_@%+=:,./-]+$/u.test(value)) return value;
  return platform === 'win32' ? `"${value.replace(/"/g, '\\"')}"` : `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Команда pachca-app одной строкой, как её вставляют в терминал. Режим production это отсутствие `--mode`. */
export function command(words: string, flags: Flags = {}): string {
  const flag = (name: string, value?: string) => (value === undefined ? [] : [value.startsWith('-') ? `--${name}=${quote(value)}` : `--${name} ${quote(value)}`]);
  return [
    `npx pachca-app ${words}`,
    ...flag('approve-consent-screen', flags.approve),
    ...flag('name', flags.name),
    ...flag('app', flags.app),
    ...flag('mode', flags.mode === 'production' ? undefined : flags.mode),
    ...(flags.force ? ['--force'] : []),
    ...flag('profile', flags.profile),
    ...(flags.json ? ['--json'] : []),
    ...flag('html', flags.html),
  ].join(' ');
}

export function plural(n: number, one: string, few: string, many: string): string {
  const form = new Intl.PluralRules('ru').select(n);
  return `${n} ${form === 'one' ? one : form === 'few' ? few : many}`;
}

const UNITS = [['дн', 86_400_000], ['ч', 3_600_000], ['мин', 60_000], ['с', 1_000]] as const;
/** Длительность двумя старшими единицами: «2 ч 5 мин», «12 с», «300 мс». */
export function durationText(ms: number): string {
  const i = UNITS.findIndex(([, size]) => ms >= size);
  if (i < 0) return `${Math.round(ms)} мс`;
  const [[unit, size], next] = [UNITS[i]!, UNITS[i + 1]];
  const rest = next ? Math.floor((ms % size) / next[1]) : 0;
  return `${Math.floor(ms / size)} ${unit}${next && rest ? ` ${rest} ${next[0]}` : ''}`;
}

export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
