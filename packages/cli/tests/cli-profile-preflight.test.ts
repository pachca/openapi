import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * The init hook checks auth before oclif parses flags. It must read `--profile`
 * and `--token` the way the command will, whatever the spelling: `-p staging`,
 * `--profile=staging`, `--token=…`. Reading only the spaced long forms made the
 * hook check the active profile while the command used another, so an expired
 * active profile blocked a command that named a healthy one.
 *
 * The real CLI runs in a child process against a local HTTP server standing in
 * for the API: no network, no live credentials.
 */

const CLI_ROOT = path.join(__dirname, '..');

let server: Server;
let base: string;
let tmpDir: string;
let child: ChildProcess | undefined;
let stderr: string;
let calls: { method: string; url: string; authorization?: string }[];

beforeEach(async () => {
  calls = [];
  stderr = '';

  server = createServer(async (req, res) => {
    for await (const _ of req) {
      /* drain */
    }
    calls.push({ method: req.method!, url: req.url!, authorization: req.headers.authorization });
    res.setHeader('content-type', 'application/json');

    if (req.method === 'POST' && req.url === '/oauth/token') {
      // The active profile's OAuth session was revoked: refreshing it would log out.
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'The refresh token is invalid' }));
    } else if (req.url === '/profile') {
      res.end(JSON.stringify({ data: { id: 1, first_name: 'Staging', last_name: 'User', email: 'staging@test.com' } }));
    } else if (req.url === '/oauth/token/info') {
      res.end(JSON.stringify({ data: { user_id: 1, scopes: ['profile:read'] } }));
    } else {
      res.statusCode = 404;
      res.end(JSON.stringify({ errors: [{ key: 'path', value: 'not_found' }] }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pachca-profile-preflight-'));
  writeConfig();
});

afterEach(async () => {
  if (child && child.exitCode === null) {
    child.kill('SIGKILL');
    await once(child, 'exit');
  }
  child = undefined;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

/**
 * The active profile `work` is an expired OAuth session the server refuses to
 * renew. `staging` is a plain token that never expires: naming it on the command
 * must let the command run, even though the active profile is dead.
 */
function writeConfig() {
  const configDir = path.join(tmpDir, 'pachca');
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(
    path.join(configDir, 'config.toml'),
    [
      'active_profile = "work"',
      '',
      '[profiles.work]',
      'type = "user"',
      'token = "expired-work-token"',
      'user = "Work"',
      'auth = "oauth"',
      'refresh_token = "refresh-work"',
      `expires_at = "${new Date(Date.now() - 60_000).toISOString()}"`,
      '',
      '[profiles.staging]',
      'type = "user"',
      'token = "staging-token"',
      'user = "Staging"',
      '',
    ].join('\n'),
  );
}

function run(args: string[]): Promise<number> {
  // A child process starts with the test runner's environment; the config and
  // the API are pointed at the isolated directory and the local server.
  child = spawn(process.execPath, [path.resolve(CLI_ROOT, 'bin/run.js'), ...args], {
    cwd: CLI_ROOT,
    env: {
      ...process.env,
      XDG_CONFIG_HOME: tmpDir,
      PACHCA_HOME: '',
      PACHCA_TOKEN: '',
      PACHCA_PROFILE: '',
      PACHCA_API_URL: base,
      PACHCA_SKIP_NEW_VERSION_CHECK: '1',
      PACHCA_SECRET_STORE: 'file',
      CI: '1',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  child.stderr!.on('data', (data) => {
    stderr += data;
  });
  return once(child, 'close').then(([code]) => code as number);
}

function authorizedCalls(): (string | undefined)[] {
  return calls.filter((call) => call.url === '/profile').map((call) => call.authorization);
}

describe('init hook reads the profile and token the command will use', () => {
  it('runs with the profile named by -p while the active profile is expired', async () => {
    const code = await run(['profile', 'get', '-p', 'staging', '--json']);

    expect(code, stderr).toBe(0);
    expect(authorizedCalls()).toEqual(['Bearer staging-token']);
    // The dead active profile is left alone: no refresh was attempted.
    expect(calls.some((call) => call.method === 'POST' && call.url === '/oauth/token')).toBe(false);
    expect(stderr).not.toContain('Вход завершён');
  });

  it('runs with the profile named by --profile= while the active profile is expired', async () => {
    const code = await run(['profile', 'get', '--profile=staging', '--json']);

    expect(code, stderr).toBe(0);
    expect(authorizedCalls()).toEqual(['Bearer staging-token']);
    expect(calls.some((call) => call.method === 'POST' && call.url === '/oauth/token')).toBe(false);
    expect(stderr).not.toContain('Вход завершён');
  });

  it('prefers --token= over an explicitly named expired profile', async () => {
    const code = await run(['profile', 'get', '--profile', 'work', '--token=flag-token', '--json']);

    expect(code, stderr).toBe(0);
    expect(authorizedCalls()).toEqual(['Bearer flag-token']);
    expect(calls.some((call) => call.method === 'POST' && call.url === '/oauth/token')).toBe(false);
  });
});
