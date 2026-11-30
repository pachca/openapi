import { randomBytes } from 'node:crypto';
import { ApiError } from './client.js';

/** The most messages one request returns: a full page means more are waiting. */
export const PAGE = 50;
const MAX_CONTENT = 4000;
const MAX_FAILURES = 5;

export interface WatchedMessage {
  id: number;
  user_id: number;
  content?: string | null;
  created_at: string;
  parent_message_id?: number | null;
  /** Set on messages a bot sent under its own name. */
  display_name?: string | null;
  source?: string | null;
  application?: { name?: string | null } | null;
  files?: { id: number; name: string; url?: string | null }[] | null;
  url?: string | null;
}

interface WatchedUser {
  first_name?: string | null;
  last_name?: string | null;
  nickname?: string | null;
  bot?: boolean;
  role?: string | null;
}

type Query = Record<string, string | number>;

export type StopReason = 'auth' | 'access' | 'error';

export interface ThreadWatcherOptions {
  chatId: number;
  /** Show only messages after this one. Without it the first check only finds the newest message. */
  after?: number;
  intervalMs: number;
  /** Return after the first check that showed a message. */
  once?: boolean;
  /** Messages from every author are shown, the token's own included. */
  includeOwn?: boolean;
  /** An API call. Returns the response body and throws ApiError, with the hint to show, on failure. */
  request: (opts: { method: 'GET'; path: string; query?: Query }) => Promise<unknown>;
  /** Writes one block to stdout and resolves once it is out. */
  write: (text: string) => Promise<void>;
  /** Reports a failed check that will be tried again. */
  onRetry: (error: string) => void;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
  /** The tag around message text. A random suffix by default, one per process. */
  tag?: string;
}

/**
 * Sign-in and rights problems stop the watch at once, like a chat that is out of reach:
 * repeating the call will not help. Everything else may pass, so it is tried again.
 */
export function stopReason(error: unknown): StopReason | null {
  if (!(error instanceof ApiError)) return null;
  const { type, code } = error.details;
  if (type === 'PACHCA_AUTH_ERROR' || type === 'PACHCA_AUTH_LOGIN_ERROR' || type === 'PACHCA_SCOPE_ERROR' || code === 401) {
    return 'auth';
  }
  if (code === 403 || code === 404) return 'access';
  return null;
}

/** The exit code for a stop: 3 for sign-in and rights, 1 for the rest. */
export function stopExitCode(reason: StopReason): number {
  return reason === 'auth' ? 3 : 1;
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.details.error;
  return error instanceof Error ? error.message : String(error);
}

/** `## Watching stopped (<reason>)`, then the error and its hint on one line. */
export function stopBlock(reason: StopReason, error: unknown): string {
  const hint = error instanceof ApiError && typeof error.details.hint === 'string' ? error.details.hint : undefined;
  const why = [errorText(error), hint && `Hint: ${hint}`].filter(Boolean).join('. ');
  return `## Watching stopped (${reason})${why ? `\n${why}` : ''}`;
}

/**
 * Set on messages a program sent with an employee's token: an agent over MCP or the CLI,
 * a script. The program names itself, so its name is cut to one short line, and it marks
 * the message only: it is no proof of who wrote it.
 */
export function via(m: WatchedMessage): string {
  if (m.source === 'personal_token') return ' via API';
  if (m.source !== 'application') return '';
  const name = Array.from(
    String(m.application?.name ?? '')
      .replace(/[\p{C}\s]+/gu, ' ')
      .trim(),
  )
    .slice(0, 60)
    .join('');
  return ` via ${name || 'a program'}`;
}

/** `<name> (user <id>[, bot|, guest])`, or `user <id>` when the name could not be read. */
export function authorLabel(userId: number, user: WatchedUser | null): string {
  const name = user ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.nickname : null;
  const kind = user?.bot ? ', bot' : user?.role === 'guest' || user?.role === 'multi_guest' ? ', guest' : '';
  return name ? `${name} (user ${userId}${kind})` : `user ${userId}`;
}

/** One message: a heading, the text in the tag, then its files and link. */
export function messageBlock(m: WatchedMessage, author: string, tag: string): string {
  const content = m.content ?? '';
  const long = content.length > MAX_CONTENT;
  const reply = m.parent_message_id ? `, reply to ${m.parent_message_id}` : '';
  const lines = [
    `### ${author}${via(m)} · ${m.created_at} · message ${m.id}${reply}`,
    `<${tag}>`,
    long ? `${content.slice(0, MAX_CONTENT)}…` : content,
    `</${tag}>`,
  ];
  if (long) lines.push(`Cut at ${MAX_CONTENT} characters: read message ${m.id} for the rest.`);
  const files = (m.files ?? []).map((f) => `${f.name} (file ${f.id})${f.url ? ` ${f.url}` : ''}`);
  if (files.length) lines.push(`Files: ${files.join('; ')}`);
  if (m.url) lines.push(`Link: ${m.url}`);
  return lines.join('\n');
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

const ABORTED = Symbol('aborted');

/** Settles with the promise, or with ABORTED as soon as the signal fires: a call in flight is left behind. */
function unlessAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T | typeof ABORTED> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(ABORTED);
  return new Promise((resolve, reject) => {
    const onAbort = () => resolve(ABORTED);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => { signal.removeEventListener('abort', onAbort); resolve(value); },
      (error) => { signal.removeEventListener('abort', onAbort); reject(error); },
    );
  });
}

function pageOf(body: unknown): WatchedMessage[] {
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as WatchedMessage[]) : [];
}

/**
 * Watches a chat or a thread and writes each batch of new messages from someone else as one
 * Markdown block, oldest first. Returns the exit code: 0 after --once, otherwise the code of the
 * stop, which is written as `## Watching stopped (<reason>)`. Returns null when the signal
 * stopped it.
 */
export async function watchThread(options: ThreadWatcherOptions): Promise<number | null> {
  const { chatId, request, write, onRetry, signal } = options;
  const sleep = options.sleep ?? defaultSleep;
  const tag = options.tag ?? `pachca_content_${randomBytes(6).toString('hex')}`;

  // Runs a call, trying a failure that may pass again after the interval.
  // The fifth failure in a row stops the watch.
  type Outcome<T> = { value: T } | { stop: number } | typeof ABORTED;
  async function call<T>(run: () => Promise<T>): Promise<Outcome<T>> {
    for (let failures = 1; ; failures++) {
      try {
        const value = await unlessAborted(run(), signal);
        return value === ABORTED ? ABORTED : { value };
      } catch (error) {
        if (signal?.aborted) return ABORTED;
        const reason = stopReason(error) ?? (failures >= MAX_FAILURES ? 'error' : null);
        if (reason) {
          await write(`${stopBlock(reason, error)}\n`);
          return { stop: stopExitCode(reason) };
        }
        onRetry(errorText(error));
        await sleep(options.intervalMs, signal);
        if (signal?.aborted) return ABORTED;
      }
    }
  }

  // Names are looked up once per author. A failed lookup (a deleted user, a bot) leaves
  // the id alone rather than stopping the watch.
  const authors = new Map<number, string>();
  async function author(m: WatchedMessage): Promise<string> {
    if (m.display_name) return `${m.display_name} (user ${m.user_id}, bot)`;
    let label = authors.get(m.user_id);
    if (label === undefined) {
      let user: WatchedUser | null = null;
      try {
        const body = await request({ method: 'GET', path: `/users/${m.user_id}` });
        user = ((body as { data?: WatchedUser } | null)?.data) ?? null;
      } catch {
        // the id alone
      }
      label = authorLabel(m.user_id, user);
      authors.set(m.user_id, label);
    }
    return label;
  }

  // The token's own user, whose messages are left out. Token info needs no scope.
  let self: number | undefined;
  if (!options.includeOwn) {
    const me = await call(async () => {
      const id = (await request({ method: 'GET', path: '/oauth/token/info' }) as { data?: { user_id?: unknown } } | null)?.data?.user_id;
      if (typeof id !== 'number') throw new Error('token info has no user_id');
      return id;
    });
    if (me === ABORTED) return null;
    if ('stop' in me) return me.stop;
    self = me.value;
  }

  // `after` stays undefined until the chat has a message: the API takes only a positive id.
  let after = options.after;
  let started = after !== undefined;
  for (;;) {
    if (signal?.aborted) return null;
    const query: Query = !started
      ? { chat_id: chatId, limit: 1 }
      : after === undefined
        ? { chat_id: chatId, order: 'asc', limit: PAGE }
        : { chat_id: chatId, after_message_id: after, order: 'asc', limit: PAGE };
    const r = await call(() => request({ method: 'GET', path: '/messages', query }));
    if (r === ABORTED) return null;
    if ('stop' in r) return r.stop;
    const page = pageOf(r.value);
    const newest = page.reduce((max, m) => Math.max(max, m.id), after ?? 0);
    let full = false;
    if (!started) {
      // The first check without a starting point only finds the newest message.
      started = true;
    } else {
      const fresh = page.filter((m) => m.id > (after ?? 0)).sort((a, b) => a.id - b.id);
      const shown = fresh.filter((m) => self === undefined || m.user_id !== self);
      if (shown.length) {
        const blocks = [`## New messages in chat ${chatId}`];
        for (const m of shown) blocks.push(messageBlock(m, await author(m), tag));
        // One write per check, so the program that wakes the agent gets the batch as one event.
        await write(`${blocks.join('\n\n')}\n`);
      }
      if (options.once && shown.length > 0) return 0;
      // A full page means more are waiting: fetch the next one right away.
      full = page.length >= PAGE;
    }
    if (newest > 0) after = newest;
    if (!full) await sleep(options.intervalMs, signal);
  }
}
