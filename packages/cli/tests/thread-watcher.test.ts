import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../src/client.js';
import { authorLabel, messageBlock, stopBlock, stopReason, via, watchThread, type ThreadWatcherOptions, type WatchedMessage } from '../src/thread-watcher.js';

const TAG = 'pachca_content_0123456789ab';
const msg = (id: number, userId: number, extra: Partial<WatchedMessage> = {}): WatchedMessage => ({
  id, user_id: userId, content: `text ${id}`, created_at: '2026-11-30T10:00:00.000Z', ...extra,
});
const users: Record<number, unknown> = {
  1: { first_name: 'Self', last_name: 'Agent' },
  2: { first_name: 'Анна', last_name: 'Иванова', role: 'user' },
  3: { first_name: '', last_name: '', nickname: 'guest3', role: 'multi_guest' },
};
const apiError = (code: number | null, type: string, extra: Record<string, unknown> = {}) =>
  new ApiError({ error: code === null ? 'Network error' : `HTTP ${code}`, code, type: type as never, ...extra });

let calls: { path: string; query?: Record<string, string | number> }[];
let written: string[];
let retries: string[];
let sleeps: number[];
let abort: AbortController;

/** Runs the watcher against a scripted API: each /messages call takes the next page, or throws it. */
function watch(pages: (WatchedMessage[] | Error)[], options: Partial<ThreadWatcherOptions> & { maxSleeps?: number; tokenInfo?: () => unknown } = {}) {
  const { maxSleeps = 10, tokenInfo, ...rest } = options;
  const queue = [...pages];
  return watchThread({
    chatId: 7,
    intervalMs: 30_000,
    tag: TAG,
    signal: abort.signal,
    request: async ({ path, query }) => {
      calls.push({ path, ...(query ? { query } : {}) });
      if (path === '/oauth/token/info') return tokenInfo ? tokenInfo() : { data: { user_id: 1, scopes: [] } };
      if (path.startsWith('/users/')) {
        const user = users[Number(path.slice('/users/'.length))];
        if (!user) throw apiError(404, 'PACHCA_API_ERROR');
        return { data: user };
      }
      const next = queue.shift() ?? [];
      if (next instanceof Error) throw next;
      return { data: next, meta: {} };
    },
    write: async (text) => { written.push(text); },
    onRetry: (error) => { retries.push(error); },
    sleep: async (ms) => {
      sleeps.push(ms);
      if (sleeps.length >= maxSleeps) abort.abort();
    },
    ...rest,
  });
}
const messageCalls = () => calls.filter((c) => c.path === '/messages').map((c) => c.query);

beforeEach(() => {
  calls = []; written = []; retries = []; sleeps = [];
  abort = new AbortController();
});

describe('message blocks', () => {
  it('prints the heading, the text in the tag, files and link', () => {
    const m = msg(12, 2, {
      content: 'Привет',
      parent_message_id: 10,
      files: [{ id: 5, name: 'a.pdf', url: 'https://files.example/a.pdf' }, { id: 6, name: 'b.png' }],
      url: 'https://app.pachca.com/chats/7?message=12',
    });
    expect(messageBlock(m, authorLabel(2, users[2] as never), TAG)).toBe([
      '### Анна Иванова (user 2) · 2026-11-30T10:00:00.000Z · message 12, reply to 10',
      `<${TAG}>`,
      'Привет',
      `</${TAG}>`,
      'Files: a.pdf (file 5) https://files.example/a.pdf; b.png (file 6)',
      'Link: https://app.pachca.com/chats/7?message=12',
    ].join('\n'));
  });

  it('cuts text over 4000 characters and says where to read the rest', () => {
    const block = messageBlock(msg(3, 2, { content: 'я'.repeat(4001) }), 'user 2', TAG);
    expect(block).toContain(`<${TAG}>\n${'я'.repeat(4000)}…\n</${TAG}>`);
    expect(block.split('\n').at(-1)).toBe('Cut at 4000 characters: read message 3 for the rest.');
    expect(messageBlock(msg(4, 2, { content: 'я'.repeat(4000) }), 'user 2', TAG)).not.toContain('Cut at');
    expect(messageBlock(msg(5, 2, { content: null }), 'user 2', TAG)).toContain(`<${TAG}>\n\n</${TAG}>`);
  });

  it('names authors: bot, guest, nickname, or the id alone', () => {
    expect(authorLabel(2, { first_name: 'Анна', last_name: null })).toBe('Анна (user 2)');
    expect(authorLabel(4, { first_name: 'Помощник', bot: true })).toBe('Помощник (user 4, bot)');
    expect(authorLabel(5, { first_name: 'Гость', role: 'guest' })).toBe('Гость (user 5, guest)');
    expect(authorLabel(3, users[3] as never)).toBe('guest3 (user 3, guest)');
    expect(authorLabel(6, null)).toBe('user 6');
  });

  it('marks what a program sent with an employee token, on one short line', () => {
    expect(via(msg(1, 2, { source: 'personal_token' }))).toBe(' via API');
    expect(via(msg(1, 2, { source: 'application', application: { name: 'Pachca\n\tCLI\u0000' } }))).toBe(' via Pachca CLI');
    expect(via(msg(1, 2, { source: 'application', application: { name: ' \n ' } }))).toBe(' via a program');
    expect(via(msg(1, 2, { source: 'application', application: { name: '😀'.repeat(70) } }))).toBe(` via ${'😀'.repeat(60)}`);
    expect(via(msg(1, 2))).toBe('');
  });
});

describe('stops', () => {
  it.each([
    [apiError(401, 'PACHCA_AUTH_ERROR'), 'auth'],
    [apiError(403, 'PACHCA_AUTH_ERROR'), 'auth'],
    [apiError(403, 'PACHCA_SCOPE_ERROR'), 'auth'],
    [apiError(null, 'PACHCA_AUTH_ERROR'), 'auth'],
    [apiError(403, 'PACHCA_API_ERROR'), 'access'],
    [apiError(404, 'PACHCA_API_ERROR'), 'access'],
    [apiError(500, 'PACHCA_API_ERROR'), null],
    [apiError(429, 'PACHCA_API_ERROR'), null],
    [apiError(400, 'PACHCA_API_ERROR'), null],
    [apiError(null, 'PACHCA_NETWORK_ERROR'), null],
    [apiError(null, 'PACHCA_TIMEOUT_ERROR'), null],
    [new Error('socket hang up'), null],
  ])('%s → %s', (error, reason) => {
    expect(stopReason(error)).toBe(reason);
  });

  it('writes the reason, then the error and its hint on one line', () => {
    expect(stopBlock('auth', apiError(401, 'PACHCA_AUTH_ERROR', { hint: 'pachca auth login' })))
      .toBe('## Watching stopped (auth)\nHTTP 401. Hint: pachca auth login');
    expect(stopBlock('error', new Error('boom'))).toBe('## Watching stopped (error)\nboom');
  });
});

describe('watching', () => {
  it('first only finds the newest message, then asks for what came after it, oldest first', async () => {
    const code = await watch([[msg(20, 2)], [msg(22, 2), msg(21, 3)]], { maxSleeps: 2 });
    expect(code).toBeNull();
    expect(messageCalls()).toEqual([
      { chat_id: 7, limit: 1 },
      { chat_id: 7, after_message_id: 20, order: 'asc', limit: 50 },
    ]);
    expect(written).toEqual([[
      '## New messages in chat 7',
      `### guest3 (user 3, guest) · 2026-11-30T10:00:00.000Z · message 21\n<${TAG}>\ntext 21\n</${TAG}>`,
      `### Анна Иванова (user 2) · 2026-11-30T10:00:00.000Z · message 22\n<${TAG}>\ntext 22\n</${TAG}>`,
    ].join('\n\n') + '\n']);
    expect(sleeps).toEqual([30_000, 30_000]);
  });

  it('never sends after_message_id=0 for an empty chat, and shows what arrives in it', async () => {
    await watch([[], [], [msg(1, 2)], []], { maxSleeps: 4 });
    expect(messageCalls()).toEqual([
      { chat_id: 7, limit: 1 },
      { chat_id: 7, order: 'asc', limit: 50 },
      { chat_id: 7, order: 'asc', limit: 50 },
      { chat_id: 7, after_message_id: 1, order: 'asc', limit: 50 },
    ]);
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('message 1');
  });

  it('leaves out its own messages, but moves past them', async () => {
    await watch([[msg(11, 1)], [msg(12, 2)]], { after: 10, maxSleeps: 2 });
    expect(calls[0].path).toBe('/oauth/token/info');
    expect(messageCalls()).toEqual([
      { chat_id: 7, after_message_id: 10, order: 'asc', limit: 50 },
      { chat_id: 7, after_message_id: 11, order: 'asc', limit: 50 },
    ]);
    expect(written).toHaveLength(1);
    expect(written[0]).toContain('message 12');
    expect(written[0]).not.toContain('message 11');
  });

  it('shows its own messages with includeOwn and asks for no token info', async () => {
    await watch([[msg(11, 1)]], { after: 10, includeOwn: true, maxSleeps: 1 });
    expect(calls.some((c) => c.path === '/oauth/token/info')).toBe(false);
    expect(written[0]).toContain('Self Agent (user 1) · 2026-11-30T10:00:00.000Z · message 11');
  });

  it('fetches the next page at once after a full one', async () => {
    const full = Array.from({ length: 50 }, (_, i) => msg(101 + i, 2));
    await watch([full, [msg(151, 2)]], { after: 100, maxSleeps: 1 });
    expect(messageCalls().map((q) => q?.after_message_id)).toEqual([100, 150]);
    expect(sleeps).toHaveLength(1);
    expect(written).toHaveLength(2);
    expect(calls.filter((c) => c.path === '/users/2')).toHaveLength(1);
  });

  it('with once, returns 0 after the first check that showed a message', async () => {
    expect(await watch([[msg(11, 1)], [], [msg(12, 2)]], { after: 10, once: true })).toBe(0);
    expect(messageCalls()).toHaveLength(3);
    expect(written).toHaveLength(1);
  });

  it('shows a bot that wrote under its own name without looking it up, and the id when the lookup fails', async () => {
    await watch([[msg(11, 4, { display_name: 'Мониторинг' }), msg(12, 9)]], { after: 10, maxSleeps: 1 });
    expect(written[0]).toContain('### Мониторинг (user 4, bot) · ');
    expect(written[0]).toContain('### user 9 · ');
    expect(calls.filter((c) => c.path.startsWith('/users/')).map((c) => c.path)).toEqual(['/users/9']);
  });

  it.each([
    [apiError(401, 'PACHCA_AUTH_ERROR', { hint: 'pachca auth login' }), 3, '## Watching stopped (auth)\nHTTP 401. Hint: pachca auth login\n'],
    [apiError(403, 'PACHCA_SCOPE_ERROR', { hint: 'pachca auth status' }), 3, '## Watching stopped (auth)\nHTTP 403. Hint: pachca auth status\n'],
    [apiError(403, 'PACHCA_API_ERROR'), 1, '## Watching stopped (access)\nHTTP 403\n'],
    [apiError(404, 'PACHCA_API_ERROR'), 1, '## Watching stopped (access)\nHTTP 404\n'],
  ])('stops at once on %s with code %i', async (error, code, block) => {
    expect(await watch([error], { after: 10 })).toBe(code);
    expect(written).toEqual([block]);
    expect(retries).toEqual([]);
    expect(sleeps).toEqual([]);
  });

  it('tries other failures again and stops on the fifth in a row', async () => {
    const fail = apiError(500, 'PACHCA_API_ERROR');
    expect(await watch([fail, fail, [msg(11, 2)], fail, fail, fail, fail, fail], { after: 10 })).toBe(1);
    // A success between failures starts the count again.
    expect(messageCalls()).toHaveLength(8);
    expect(retries).toEqual(Array(6).fill('HTTP 500'));
    expect(written.at(-1)).toBe('## Watching stopped (error)\nHTTP 500\n');
  });

  it('stops when its own user cannot be read', async () => {
    expect(await watch([], { tokenInfo: () => { throw apiError(401, 'PACHCA_AUTH_ERROR'); } })).toBe(3);
    expect(written).toEqual(['## Watching stopped (auth)\nHTTP 401\n']);
    expect(messageCalls()).toEqual([]);
  });

  it('returns null without a stop line when the signal fires', async () => {
    abort.abort();
    expect(await watch([[msg(11, 2)]], { after: 10 })).toBeNull();
    expect(written).toEqual([]);
  });
});
