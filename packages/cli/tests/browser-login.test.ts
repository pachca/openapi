import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserLogin, hasLocalBrowser } from '../src/browser-login.js';

const issuer = 'https://api.pachca.com';
const endpoint = 'https://app.pachca.com/apps/authorize';
const realFetch = globalThis.fetch;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function mockServer(serverIssuer = issuer) {
  vi.stubEnv('PACHCA_API_URL', issuer + '/api/shared/v1');
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ issuer: serverIssuer, authorization_endpoint: endpoint }))
    .mockResolvedValueOnce(Response.json({ access_token: 'access', refresh_token: 'refresh' }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function callback(url: string) {
  const page = new URL(url);
  const target = new URL(page.searchParams.get('redirect_uri')!);
  target.search = new URLSearchParams({
    code: 'code',
    state: page.searchParams.get('state')!,
    iss: issuer,
  }).toString();
  return target;
}

describe('browser login', () => {
  it('uses the device flow for remote and headless terminals', () => {
    expect(hasLocalBrowser({ SSH_CONNECTION: 'remote' }, 'darwin')).toBe(false);
    expect(hasLocalBrowser({}, 'linux')).toBe(false);
    expect(hasLocalBrowser({ DISPLAY: ':1' }, 'linux')).toBe(true);
    expect(hasLocalBrowser({}, 'win32')).toBe(true);
  });

  it('ignores unrelated callbacks, exchanges the code once and closes the socket', async () => {
    const fetch = mockServer();
    let page!: URL;
    const replies: number[] = [];
    const result = await browserLogin('laptop', async (url) => {
      page = new URL(url);
      for (const [key, value] of [
        ['state', 'wrong'],
        ['iss', 'https://wrong.example'],
      ]) {
        const bad = callback(url);
        bad.searchParams.set(key, value);
        replies.push((await realFetch(bad)).status);
      }
      const duplicate = callback(url);
      duplicate.searchParams.append('code', 'other');
      replies.push((await realFetch(duplicate)).status);
      await realFetch(callback(url));
      return true;
    });
    expect(replies).toEqual([400, 400, 400]);
    expect(result?.access_token).toBe('access');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(page.origin + page.pathname).toBe(endpoint);
    const params = page.searchParams;
    expect(params.get('client_id')).toBe('pachca_cli');
    expect(params.get('code_challenge_method')).toBe('S256');
    expect(params.get('state')).toHaveLength(43);
    expect(params.has('device_name')).toBe(false);
    const [target, init] = fetch.mock.calls[1];
    const form = new URLSearchParams(init.body);
    expect(target).toBe(issuer + '/api/shared/v1/oauth/token');
    expect(form.get('redirect_uri')).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/callback$/);
    expect(form.get('redirect_uri')).toBe(params.get('redirect_uri'));
    expect(form.get('device_name')).toBe('laptop');
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code')).toBe('code');
    expect(createHash('sha256').update(form.get('code_verifier')!).digest('base64url')).toBe(
      params.get('code_challenge'),
    );
    await expect(realFetch(callback(page.href))).rejects.toThrow();
  });

  it('falls back when the browser cannot start', async () => {
    mockServer();
    await expect(browserLogin(undefined, async () => false)).resolves.toBeUndefined();
  });

  it('does not downgrade when discovery returns the wrong issuer', async () => {
    mockServer('https://wrong.example');
    const launch = vi.fn();
    await expect(browserLogin(undefined, launch)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(launch).not.toHaveBeenCalled();
  });

  it('stops on user denial', async () => {
    const fetch = mockServer();
    await expect(
      browserLogin(undefined, async (url) => {
        const deny = callback(url);
        deny.searchParams.delete('code');
        deny.searchParams.set('error', 'access_denied');
        await realFetch(deny);
        return true;
      }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('closes the listener on timeout', async () => {
    mockServer();
    let target!: URL;
    await expect(
      browserLogin(
        undefined,
        async (url) => {
          target = callback(url);
          return true;
        },
        50,
      ),
    ).rejects.toMatchObject({ code: 'login_timeout' });
    await expect(realFetch(target)).rejects.toThrow();
  });
});
