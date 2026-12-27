import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { CliError, EXIT } from './io.js';

/** Файл JSON, который написала сама команда: по номеру формата и точкам входа. */
function isReport(file: string): boolean {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown; entries?: unknown } | null;
    return typeof data?.version === 'number' && Array.isArray(data.entries);
  } catch {
    return false;
  }
}

/**
 * Файл отчёта из `--html` и `--json`. Среди файлов приложения ему не место: корневой index.html следующая загрузка сделала бы
 * экраном, а public отдала бы статикой. JSON пишется только поверх прежнего отчёта, а не поверх package.json.
 */
export function reportFile(dir: string, to: string, type: 'html' | 'json', example: string): string {
  const file = resolve(dir, to);
  const own = relative(dir, file).split(sep).join('/').toLowerCase();
  const taken = type === 'html' ? own === 'index.html' : existsSync(file) && !isReport(file);
  if (own.endsWith(`.${type}`) && !taken && !/^(public|src|server)\//.test(own)) return file;
  const free = type === 'html' ? 'и не корневой index.html' : 'и не занятый другими данными';
  throw new CliError(`--${type} <файл>: укажите файл .${type} вне public, src и server ${free}, например ${example}`, EXIT.usage);
}

export function writeReport(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
