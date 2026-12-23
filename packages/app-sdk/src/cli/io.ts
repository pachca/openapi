import { spawn, spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Io {
  cwd: string;
  env: Record<string, string | undefined>;
  tty: boolean;
  outTty: boolean;
  err(text: string): void;
  out(text: string): void;
  ask(prompt: string, options?: { hidden?: boolean; preserveWhitespace?: boolean }): Promise<string>;
  run(command: string, args: string[], options?: { cwd?: string; env?: Record<string, string> }): { status: number | null };
  exec(command: string, args: string[], options?: { input?: string; env?: Record<string, string> }): Promise<ExecResult>;
  fetch: typeof fetch;
  sleep(ms: number): Promise<void>;
}

export interface ExecResult {
  status: number | null;
  stdout: string;
  stderr: string;
  missing: boolean;
}

export function nodeIo(): Io {
  return {
    cwd: process.cwd(),
    env: process.env,
    tty: Boolean(process.stdin.isTTY && process.stderr.isTTY),
    outTty: Boolean(process.stdout.isTTY),
    err: (t) => void process.stderr.write(t),
    out: (t) => void process.stdout.write(t),
    ask: askLine,
    run(command, args, options = {}) {
      const r = spawnSync(command, args, {
        cwd: options.cwd,
        env: options.env ? { ...process.env, ...options.env } : process.env,
        encoding: 'utf8',
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      return { status: r.status };
    },
    exec: (command, args, options = {}) =>
      new Promise((done) => {
        // Ошибки команда пишет в файл: выходя сразу после записи, в канал она успевает отдать только первые килобайты,
        // и длинный отказ (список прав большого приложения) пришёл бы обрезанным
        const dir = mkdtempSync(join(tmpdir(), 'pachca-app-'));
        const file = join(dir, 'stderr');
        const fd = openSync(file, 'w', 0o600);
        const child = spawn(command, args, {
          env: options.env ? { ...process.env, ...options.env } : process.env,
          stdio: ['pipe', 'pipe', fd],
          shell: process.platform === 'win32',
        });
        let stdout = '';
        let finished = false;
        const finish = (status: number | null, missing: boolean) => {
          if (finished) return; // без команды приходят и error, и close
          finished = true;
          closeSync(fd);
          const stderr = readFileSync(file, 'utf8');
          rmSync(dir, { recursive: true, force: true });
          done({ status, stdout, stderr, missing });
        };
        child.stdout!.setEncoding('utf8').on('data', (c: string) => (stdout += c));
        child.on('error', (e: NodeJS.ErrnoException) => finish(null, e.code === 'ENOENT'));
        child.on('close', (status) => finish(status, false));
        child.stdin!.on('error', () => {});
        child.stdin!.end(options.input ?? '');
      }),
    fetch: (...a) => fetch(...a),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

function askLine(prompt: string, options: { hidden?: boolean; preserveWhitespace?: boolean } = {}): Promise<string> {
  // Скрытое значение из канала (секрет) читается целиком: в нём бывают переводы строк (ключ PEM), срезается только последний.
  if (options.hidden && !process.stdin.isTTY) return readPiped();
  return new Promise((done) => {
    const stdin = process.stdin;
    const raw = Boolean(options.hidden && stdin.isTTY);
    let buf = '';
    if (stdin.isTTY) process.stderr.write(prompt);
    if (raw) stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    const finish = () => {
      stdin.off('data', onData);
      stdin.off('end', finish);
      if (raw) {
        stdin.setRawMode(false);
        process.stderr.write('\n');
      }
      stdin.pause();
      done(options.preserveWhitespace ? buf : buf.trim());
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (raw && ch === '\u0003') {
          stdin.setRawMode(false);
          process.exit(130);
        }
        if (ch === '\r' || ch === '\n') return finish();
        if (raw && (ch === '\u007f' || ch === '\b')) buf = buf.slice(0, -1);
        else buf += ch;
      }
    };
    stdin.on('data', onData);
    stdin.on('end', finish);
    stdin.resume();
  });
}

async function readPiped(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

const paint = (on: boolean, code: number) => (t: string) => (on ? `\x1b[${code}m${t}\x1b[0m` : t);

export function colors(io: Io, tty = io.tty) {
  const on = tty && !io.env.NO_COLOR;
  return { dim: paint(on, 2), green: paint(on, 32), red: paint(on, 31), cyan: paint(on, 36), bold: paint(on, 1) };
}

export const warn = (io: Io, text: string) => io.err(`  ${colors(io).cyan('!')} ${text}\n`);

/** Коды выхода pachca-app: по ним CI и агент отличают, что делать дальше (README, «Коды выхода»). */
export const EXIT = {
  error: 1,
  usage: 2,
  check: 3,
  consent: 4,
  sdk: 5,
  refused: 6,
  conflict: 7,
  network: 8,
} as const;

export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode: number = EXIT.error,
    /** Код отказа Пачки и проблемы по одной: `ship --json` отдаёт их полями, в тексте они тоже есть. */
    readonly details: { code?: string; problems?: string[] } = {},
  ) {
    super(message);
  }
}

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

/** `pause`: отказ, который не сбой (Пачка ждёт согласия). Текст вместо «ошибка», сам отказ идёт дальше. */
export async function step<T>(
  io: Io,
  label: string,
  fn: (log: (m: string) => void) => T | Promise<T>,
  detail?: (r: T) => string,
  pause?: (e: unknown) => string | undefined,
): Promise<T> {
  const c = colors(io);
  const pad = label.padEnd(14);
  const logs: string[] = [];
  let i = 0;
  const timer = io.tty ? setInterval(() => io.err(`\r  ${c.cyan(FRAMES[i++ % FRAMES.length]!)} ${pad}`), 80) : undefined;
  const started = Date.now();
  const clear = io.tty ? '\r\x1b[2K' : '';
  try {
    const r = await fn((m) => void logs.push(m));
    if (timer) clearInterval(timer);
    io.err(`${clear}  ${c.green('✔')} ${pad}${detail ? detail(r) : ''} ${c.dim(`${((Date.now() - started) / 1000).toFixed(1)}s`)}\n`);
    return r;
  } catch (e) {
    if (timer) clearInterval(timer);
    const waits = pause?.(e);
    if (waits) {
      io.err(`${clear}  ${c.cyan('!')} ${pad}${waits}\n`);
      throw e;
    }
    io.err(`${clear}  ${c.red('✖')} ${pad}${c.red('ошибка')}\n`);
    for (const l of logs) io.err(`${c.dim('    │')} ${l.split('\n').join(`\n${c.dim('    │')} `)}\n`);
    throw e;
  }
}

export async function confirm(io: Io, question: string, byDefault = false): Promise<boolean> {
  if (!io.tty) return false;
  const answer = (await io.ask(question)).trim();
  if (!answer) return byDefault;
  return /^(y|yes|д|да)$/i.test(answer);
}
