import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import * as path from 'node:path';

let server: Server;
let child: ChildProcess | undefined;
let base: string;
let stdout: string;
let stderr: string;
let calls: { url: string; authorization?: string }[];
let pages: unknown[][];
let messagesStatus: number;
let messagesBody: unknown;

const message = (id: number, userId: number, content: string) => ({
  id, user_id: userId, content, created_at: '2026-11-30T10:00:00.000Z', url: `https://app.pachca.com/chats/7?message=${id}`,
});

beforeEach(async () => {
  calls = []; stdout = ''; stderr = '';
  pages = []; messagesStatus = 200; messagesBody = undefined;
  server = createServer(async (req, res) => {
    for await (const _ of req) { /* drain */ }
    calls.push({ url: req.url!, authorization: req.headers.authorization });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/oauth/token/info') {
      res.end(JSON.stringify({ data: { user_id: 1, scopes: ['messages:read'] } }));
    } else if (req.url === '/users/2') {
      res.end(JSON.stringify({ data: { id: 2, first_name: 'Анна', last_name: 'Иванова', role: 'user', bot: false } }));
    } else if (req.url?.startsWith('/messages?')) {
      res.statusCode = messagesStatus;
      res.end(JSON.stringify(messagesBody ?? { data: pages.shift() ?? [], meta: { paginate: { next_page: null } } }));
    } else {
      res.statusCode = 404; res.end(JSON.stringify({ errors: [{ key: 'path', value: 'not_found' }] }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterEach(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGKILL'); await once(child, 'exit');
  }
  child = undefined;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function run(args: string[] = []) {
  child = spawn(process.execPath, [path.resolve('bin/run.js'), 'messages', 'watch', '--token', 'test-token', ...args], {
    env: { ...process.env, PACHCA_TOKEN: '', PACHCA_API_URL: base, PACHCA_SKIP_NEW_VERSION_CHECK: '1', PACHCA_SECRET_STORE: 'file' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout!.on('data', (data) => { stdout += data; });
  child.stderr!.on('data', (data) => { stderr += data; });
  return once(child, 'exit');
}

const tagged = (text: string) => text.replace(/pachca_content_[0-9a-f]{12}/g, 'pachca_content_TAG');

describe('messages watch command', () => {
  it('with --once prints the new messages of others as one block and exits 0', async () => {
    pages = [[message(11, 1, 'своё'), message(12, 2, 'Привет')]];
    const [code] = await run(['7', '--after-message-id', '10', '--once']);
    expect(code, stderr).toBe(0);
    expect(tagged(stdout)).toBe([
      '## New messages in chat 7',
      '',
      '### Анна Иванова (user 2) · 2026-11-30T10:00:00.000Z · message 12',
      '<pachca_content_TAG>',
      'Привет',
      '</pachca_content_TAG>',
      'Link: https://app.pachca.com/chats/7?message=12',
      '',
    ].join('\n'));
    expect(calls.map((c) => c.url)).toEqual([
      '/oauth/token/info',
      '/messages?chat_id=7&after_message_id=10&order=asc&limit=50',
      '/users/2',
    ]);
    expect(calls.every((c) => c.authorization === 'Bearer test-token')).toBe(true);
    expect(stderr).toBe('');
  });

  it('with --include-own reads no token info and shows its own messages', async () => {
    pages = [[message(11, 1, 'своё')]];
    const [code] = await run(['--chat-id', '7', '--after-message-id', '10', '--once', '--include-own']);
    expect(code, stderr).toBe(0);
    expect(calls.some((c) => c.url === '/oauth/token/info')).toBe(false);
    expect(stdout).toContain('message 11');
  });

  it.each([
    [401, { error: 'invalid_token', error_description: 'The access token is invalid' }, 3,
      '## Watching stopped (auth)\nThe access token is invalid. Hint: token from --token or PACHCA_TOKEN is invalid or revoked\n'],
    [403, { errors: [{ key: 'chat', value: 'forbidden', message: 'Нет доступа' }] }, 1, '## Watching stopped (access)\nchat: Нет доступа\n'],
    [404, { errors: [{ key: 'chat', value: 'not_found', message: 'Не найден' }] }, 1, '## Watching stopped (access)\nchat: Не найден\n'],
  ])('stops on HTTP %i with the stop line (%o) and code %i', async (status, body, exitCode, block) => {
    messagesStatus = status; messagesBody = body;
    const [code] = await run(['7', '--after-message-id', '10']);
    expect(code, stderr).toBe(exitCode);
    expect(stdout).toBe(block);
  });

  it('tries a failed check again after the interval and says so on stderr', async () => {
    messagesStatus = 500; messagesBody = { errors: [{ key: 'server', value: 'error', message: 'Сбой' }] };
    const exit = run(['7', '--after-message-id', '10', '--interval', '10', '--no-retry']);
    await vi.waitFor(() => expect(stderr).toContain('messages watch: check failed (server: Сбой)'), { timeout: 5_000 });
    expect(stdout).toBe('');
    child!.kill('SIGINT');
    expect((await exit)[0]).toBe(0);
  });

  it('exits 0 on SIGINT while it waits for the next check', async () => {
    const exit = run(['7', '--after-message-id', '10']);
    await vi.waitFor(() => expect(calls.some((c) => c.url.startsWith('/messages?'))).toBe(true), { timeout: 5_000 });
    child!.kill('SIGINT');
    expect((await exit)[0]).toBe(0);
    expect(stdout).toBe('');
  });

  it.each([
    [['7', '--interval', '5']],
    [['7', '--after-message-id', '0']],
    [['7', '-o', 'table']],
    [['7', '--quiet']],
    [[]],
  ])('rejects %j before any request', async (args) => {
    const [code] = await run(args);
    expect(code).toBe(2);
    expect(calls).toEqual([]);
    expect(stdout).toBe('');
  });

  it.each([
    [['7'], '/messages?chat_id=7&limit=1'],
    [['7', '--after-message-id', '10'], '/messages?chat_id=7&after_message_id=10&order=asc&limit=50'],
  ])('--dry-run %j prints the first messages request and sends nothing', async (args, url) => {
    const [code] = await run([...args, '--dry-run']);
    expect(code).toBe(0);
    expect(calls).toEqual([]);
    // Without a terminal the preview is JSON, like any other output.
    expect(JSON.parse(stdout)).toMatchObject({ dry_run: true, method: 'GET', url: `${base}${url}` });
  });
});
