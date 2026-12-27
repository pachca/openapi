// Терминал и CLI Пачки понарошку: команды pachca-app получают ответы теста, вывод собирается в строки.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_API } from '../src/cli/api.ts';
import type { ExecResult, Io } from '../src/cli/io.ts';
import { LIMIT_FIELDS, type Limits } from '../src/limits.ts';

export type Call = { command: string; args: string[]; env?: Record<string, string>; input?: string };

export function fakeIo(
  opts: {
    tty?: boolean;
    answers?: string[];
    run?: (c: Call) => { status?: number | null };
    exec?: (c: Call) => Partial<ExecResult>;
    fetch?: (url: string) => Response;
    env?: Record<string, string>;
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'pachca-app-'));
  const calls: Call[] = [];
  const execs: Call[] = [];
  const answers = [...(opts.answers ?? [])];
  let err = '';
  let out = '';
  const io: Io = {
    cwd: dir,
    env: { HOME: dir, ...opts.env },
    tty: opts.tty ?? false,
    outTty: false,
    err: (t) => void (err += t),
    out: (t) => void (out += t),
    ask: async () => answers.shift() ?? '',
    run: (command, args, o) => {
      const c = { command, args, env: o?.env };
      calls.push(c);
      return { status: 0, ...opts.run?.(c) };
    },
    exec: async (command, args, o) => {
      const c = { command, args, env: o?.env, input: o?.input };
      execs.push(c);
      return { status: 0, stdout: '', stderr: '', missing: false, ...opts.exec?.(c) };
    },
    fetch: async (url) => (opts.fetch ?? (() => new Response('{}')))(String(url)),
    sleep: async () => {},
  };
  return { io, dir, calls, execs, err: () => err, out: () => out };
}

export const api = { url: DEFAULT_API };
/** Источники лимитов: названные заданы пространству, остальные общие у платформы. */
export const limitSources = (...company: (keyof Limits)[]) =>
  Object.fromEntries(LIMIT_FIELDS.map((f) => [f, company.includes(f) ? 'company' : 'default'])) as Record<keyof Limits, 'default' | 'company'>;
export const cliError = (body: object) => ({ status: 1, stderr: `${JSON.stringify(body)}\n` });
