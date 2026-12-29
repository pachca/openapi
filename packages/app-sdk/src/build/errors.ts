import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { BuiltFunction } from '../app.js';
import * as analyzer from './analyzer.js';

/** Проверка всех исходников, без списка функций. */
export type ResultCheck = 'unusedResults' | 'plainResults';

// На Linux при API.close() tsgo иногда дописывает «context canceled» прямо в stderr.
// Только завершившийся успешно анализ можно отделить от этой диагностики остановки.
function analyze(dir: string, names: string[]): Record<string, string[]>;
function analyze(dir: string, names: ResultCheck): string[];
function analyze(dir: string, names: string[] | ResultCheck) {
  // При запуске исходников ещё нет исполняемого JS для дочернего Node.
  if (import.meta.url.endsWith('.ts')) return typeof names === 'string' ? analyzer[names](dir) : analyzer.exportedErrors(dir, names);
  const entry = fileURLToPath(new URL('./analyze-types.js', import.meta.url));
  const result = spawnSync(process.execPath, [entry], {
    cwd: dir, input: JSON.stringify(names), encoding: 'utf8', maxBuffer: 64 << 20,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || `Анализ типов прерван: ${result.signal ?? result.status}`);
  const output = JSON.parse(result.stdout);
  const diagnostics = result.stderr.replace(/^context canceled\r?\n/gm, '');
  if (diagnostics) process.stderr.write(diagnostics);
  return output;
}

export function inferErrors(dir: string, functions: Record<string, BuiltFunction>) {
  const names = Object.keys(functions).filter((name) => functions[name].callers?.api);
  if (!names.length) return;
  for (const [name, errors] of Object.entries(analyze(dir, names))) functions[name].errors = errors;
}

export function unusedResults(dir: string) {
  return analyze(dir, 'unusedResults');
}

export function plainResults(dir: string) {
  return analyze(dir, 'plainResults');
}
