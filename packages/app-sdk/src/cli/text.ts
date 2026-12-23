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

export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
