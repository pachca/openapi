#!/usr/bin/env node
//
// Do the registries carry what releases.json declares? Once a day
// (.github/workflows/registries.yml) this compares the top version of every
// npm product in apps/docs/data/releases.json on main with where its publish
// workflow puts it:
//
//   every npm package  the version on npm, and the dist-tag on it: `latest`,
//                      or `next` for a pre-release X.Y.Z-beta.N
//   SDK                PyPI (X.Y.ZbN for a beta), NuGet, the tags v<X> and
//                      sdk/go/generated/v<X>, the Go module proxy, the JitPack
//                      build of the Kotlin SDK, and the GitHub Release v<X>
//                      with openapi.yaml and openapi.en.yaml
//   n8n                the tag n8n-v<X> and its GitHub Release
//   MCP manifest       server.json in the MCP Registry, as its latest version
//
// A publish workflow finishes a release that broke halfway on its next run on
// main, but none runs by itself: main moves only at a release or a hotfix (and
// generator.yml and n8n.yml run then only when their paths changed), and the
// MCP Registry is published by hand. This check is what notices a release that
// stopped, and a version published past releases.json (a dist-tag on another
// version).
//
// Results: `ok`; `missing`, a mismatch; `pending`, a mismatch of a version
// that reached main less than GRACE_HOURS ago and is still being published;
// `unknown`, a registry that did not answer or cannot say yet (no answer, 408,
// 429, 5xx, a GitHub 403, a JitPack build in progress); `broken`, an answer or
// data the check cannot read, so the check itself needs a fix. `missing` and
// `broken` fail the run and, with PACHCA_WEBHOOK_URL set, post one message to
// Pachca through a bot's incoming webhook. `--announce` posts even when
// everything matches: the workflow does so on a push of its own files and on
// a manual run, to show the webhook works. In GitHub Actions a missing
// PACHCA_WEBHOOK_URL fails the run, so a lost secret shows before a release
// needs it, and so does a webhook answer other than `OK`.
//
// The products, their publish workflows and their versions all come from the
// ref, not from the checkout: a run on develop checks what main released, and a
// product develop has added but main has not released yet is skipped.
//
// Usage: git fetch origin main && node scripts/check-registries.mjs [--ref <ref>] [--announce]
// The default ref is origin/main, and it must be where GitHub's main is.

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { RELEASES } from './lib/declarations.mjs';
import { PACKAGES } from './lib/products.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
};
const REF = arg('ref') ?? 'origin/main';
const ANNOUNCE = process.argv.includes('--announce');
const GRACE_HOURS = 3;
const TIMEOUT = 30_000;
const PRERELEASE = /-beta\.([1-9]\d*)$/;
const REPO = process.env.GITHUB_REPOSITORY ?? 'pachca/openapi';
const GITHUB_TOKEN = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
const IN_CI = process.env.GITHUB_ACTIONS === 'true';
const WEBHOOK = process.env.PACHCA_WEBHOOK_URL;
const JITPACK = 'https://jitpack.io/com/github/pachca/openapi';

// Names in the Pachca message: the readers are the team, not the code.
const NAMES = {
  sdk: 'SDK',
  cli: 'CLI',
  n8n: 'нода n8n',
  generator: 'генератор',
  mcp: 'MCP-манифест',
  apps: 'SDK приложений',
};

// releases.json grows by every release: no 1 MiB default buffer.
const git = (...args) => execFileSync('git', args, { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 }).trim();

const tops = new Map();
/** The top version of each product in releases.json at a commit. Throws when it cannot be read. */
function topVersions(ref) {
  if (!tops.has(ref)) {
    const top = {};
    for (const entry of JSON.parse(git('show', `${ref}:${RELEASES}`))) {
      if (!entry.backfill && !(entry.product in top)) top[entry.product] = entry.version;
    }
    tops.set(ref, top);
  }
  return tops.get(ref);
}

/** The workflow that publishes each product on the ref: the one that runs check-release.mjs for it. */
function publishWorkflows(ref) {
  const found = {};
  const dir = '.github/workflows/';
  for (const path of git('ls-tree', '--name-only', ref, dir).split('\n').filter((f) => /\.ya?ml$/.test(f))) {
    for (const m of git('show', `${ref}:${path}`).matchAll(/check-release\.mjs\s+--product\s+([\w-]+)/g)) {
      (found[m[1]] ??= new Set()).add(path.slice(dir.length));
    }
  }
  return found;
}

/** The products the ref's scripts/lib/products.mjs lists. */
function productsOn(ref) {
  return new Set([...git('show', `${ref}:scripts/lib/products.mjs`).matchAll(/product:\s*'([\w-]+)'/g)].map((m) => m[1]));
}

/** GET a URL: { status, body } with status 0 when it did not answer. */
async function get(url, headers = {}) {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT) });
    return { status: res.status, body: res.ok ? await res.text() : '' };
  } catch {
    return { status: 0, body: '' };
  }
}

const json = (body) => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

const githubHeaders = () => ({
  accept: 'application/vnd.github+json',
  ...(GITHUB_TOKEN ? { authorization: `Bearer ${GITHUB_TOKEN}` } : {}),
});

// A result: `what` was checked, `state`, an optional `detail` (what is wrong
// when the thing is there but not as declared) and `fix`, the kind of action
// that finishes it (FIXES below).
const ok = (what) => ({ what, state: 'ok' });
const missing = (what, fix, detail = null) => ({ what, state: 'missing', fix, detail });
const unknown = (what, detail) => ({ what, state: 'unknown', detail });
const broken = (what, detail) => ({ what, state: 'broken', fix: 'broken', detail });
const transient = (status) => status === 0 || status === 408 || status === 429 || status >= 500;
/** A status the check did not expect: a passing outage, or a request that no longer works. */
const failed = (what, status) =>
  transient(status) ? unknown(what, status ? `ответил ${status}` : 'не ответил') : broken(what, `ответил ${status}`);

async function checkNpm(name, version, what = 'npm') {
  // The abbreviated document carries the versions and the dist-tags.
  const { status, body } = await get(`https://registry.npmjs.org/${name.replace('/', '%2f')}`, {
    accept: 'application/vnd.npm.install-v1+json',
  });
  if (status === 404) return missing(what, 'first', 'пакета нет');
  if (status !== 200) return failed(what, status);
  const doc = json(body);
  if (!doc) return broken(what, 'ответил не JSON');
  if (!doc.versions?.[version]) return missing(what, 'rerun');
  const tag = PRERELEASE.test(version) ? 'next' : 'latest';
  const tagged = doc['dist-tags']?.[tag];
  if (tagged !== version) return { ...missing(what, 'dist-tag', tagged ? `${tag} на ${tagged}` : `метки ${tag} нет`), tag, name };
  return ok(what);
}

async function checkPypi(version) {
  // PEP 440 spelling of a pre-release, as sdk.yml publishes it.
  const pep = version.replace(PRERELEASE, 'b$1');
  const { status } = await get(`https://pypi.org/pypi/pachca-sdk/${pep}/json`);
  if (status === 200) return ok('PyPI');
  if (status === 404) return missing('PyPI', 'rerun');
  return failed('PyPI', status);
}

async function checkNuget(version) {
  const { status, body } = await get('https://api.nuget.org/v3-flatcontainer/pachca.sdk/index.json');
  if (status === 404) return missing('NuGet', 'rerun');
  if (status !== 200) return failed('NuGet', status);
  const doc = json(body);
  if (!Array.isArray(doc?.versions)) return broken('NuGet', 'ответил без списка версий');
  return doc.versions.includes(version.toLowerCase()) ? ok('NuGet') : missing('NuGet', 'rerun');
}

async function checkGoProxy(version) {
  const what = 'прокси Go';
  const { status } = await get(`https://proxy.golang.org/github.com/pachca/openapi/sdk/go/generated/@v/v${version}.info`);
  if (status === 200) return ok(what);
  // The proxy answers 404 or 410 for a version it cannot fetch from the tag.
  if (status === 404 || status === 410) return missing(what, 'go');
  return failed(what, status);
}

async function checkJitpack(version) {
  const what = 'JitPack';
  const { status, body } = await get(`https://jitpack.io/api/builds/com.github.pachca/openapi/v${version}`);
  if (status !== 200) return failed(what, status);
  const build = json(body);
  if (!build?.status) return broken(what, 'ответил без статуса сборки');
  const state = String(build.status).toLowerCase();
  if (state === 'ok') return ok(what);
  if (state === 'error') return missing(what, 'jitpack-log', 'сборка упала');
  // An unknown tag, or a tag no one asked JitPack to build yet.
  if (state === 'tagnotfound' || state === 'none') return missing(what, 'jitpack-start');
  return unknown(what, `сборка в состоянии ${build.status}`);
}

function checkTag(tags, tag) {
  return tags.has(tag) ? ok(`тег ${tag}`) : missing(`тег ${tag}`, 'rerun');
}

async function checkRelease(tag, assets = []) {
  const what = 'GitHub Release';
  const { status, body } = await get(`https://api.github.com/repos/${REPO}/releases/tags/${encodeURIComponent(tag)}`, githubHeaders());
  if (status === 404) return missing(what, 'rerun');
  // GitHub answers 403 to a client over its rate limit.
  if (status === 403) return unknown(what, 'ответил 403');
  if (status !== 200) return failed(what, status);
  const release = json(body);
  if (!release) return broken(what, 'ответил не JSON');
  const names = new Set((release.assets ?? []).map((a) => a.name));
  const lacking = assets.filter((name) => !names.has(name));
  return lacking.length ? missing(what, 'rerun', `без ${lacking.join(', ')}`) : ok(what);
}

async function checkMcpRegistry(version) {
  const what = 'каталог MCP';
  const servers = [];
  let cursor;
  // A handful of versions today: follow the cursor anyway, at most ten pages.
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ search: 'com.pachca/mcp', ...(cursor ? { cursor } : {}) });
    const { status, body } = await get(`https://registry.modelcontextprotocol.io/v0.1/servers?${query}`);
    // The list always exists: a 404 here means the API moved.
    if (status !== 200) return failed(what, status);
    const doc = json(body);
    if (!Array.isArray(doc?.servers)) return broken(what, 'ответил без списка серверов');
    servers.push(...doc.servers.filter((s) => s.server?.name === 'com.pachca/mcp'));
    cursor = doc.metadata?.nextCursor;
    if (!cursor) break;
  }
  const entry = servers.find((s) => s.server.version === version);
  if (!entry) return missing(what, 'mcp');
  // A pre-release never becomes the latest version there.
  const latest = entry._meta?.['io.modelcontextprotocol.registry/official']?.isLatest;
  if (!PRERELEASE.test(version) && latest === false) return missing(what, 'mcp', 'версия не последняя');
  return ok(what);
}

/**
 * Products whose top version reached main less than GRACE_HOURS ago. A commit
 * can reach main long after it was made (a release waits for a back-merge, then
 * promote fast-forwards), so for main this asks GitHub when main moved: main as
 * it stood GRACE_HOURS ago is the `before` of the oldest push since. Otherwise,
 * or when GitHub does not answer, it falls back to the time of the commit that
 * first declared the version.
 */
async function freshProducts(top) {
  const products = Object.keys(top);
  if (REF === 'origin/main') {
    const since = Date.now() - GRACE_HOURS * 3600_000;
    const { status, body } = await get(
      `https://api.github.com/repos/${REPO}/activity?ref=refs/heads/main&time_period=day&per_page=100`,
      githubHeaders(),
    );
    const events = status === 200 ? json(body) : null;
    if (Array.isArray(events)) {
      const recent = events.filter((e) => Date.parse(e.timestamp) >= since);
      if (!recent.length) return new Set();
      const oldest = recent.reduce((a, b) => (Date.parse(a.timestamp) <= Date.parse(b.timestamp) ? a : b));
      try {
        const then = topVersions(oldest.before);
        return new Set(products.filter((p) => then[p] !== top[p]));
      } catch {
        // `before` is unknown here (a new branch, or not fetched): fall back.
      }
    }
  }
  const log = git('log', '--format=%H %ct', REF, '--', RELEASES).split('\n').filter(Boolean);
  const now = Date.now() / 1000;
  return new Set(
    products.filter((p) => {
      let at = null;
      for (const line of log) {
        const [sha, time] = line.split(' ');
        if (topVersions(sha)[p] !== top[p]) break;
        at = Number(time);
      }
      return at !== null && now - at < GRACE_HOURS * 3600;
    }),
  );
}

// One call for the tags and main: the tags are checked against GitHub, and a
// stale origin/main would make every line of the report wrong.
const remote = git('ls-remote', 'origin', 'refs/heads/main', 'refs/tags/*')
  .split('\n')
  .map((line) => line.split('\t'))
  .filter(([, ref]) => ref && !ref.endsWith('^{}'));
const tags = new Set(remote.filter(([, ref]) => ref.startsWith('refs/tags/')).map(([, ref]) => ref.slice('refs/tags/'.length)));
const mainSha = remote.find(([, ref]) => ref === 'refs/heads/main')?.[0];
if (REF === 'origin/main' && git('rev-parse', REF) !== mainSha) {
  console.log('::error::origin/main отстаёт от main на GitHub: сначала git fetch origin main');
  process.exit(1);
}

if (IN_CI && !WEBHOOK) {
  console.log('::error::PACHCA_WEBHOOK_URL is empty: set the secret PACHCA_RELEASES_WEBHOOK of the release environment');
  process.exitCode = 1;
}

const top = topVersions(REF);
const workflows = publishWorkflows(REF);
const released = productsOn(REF);
const listed = git('show', `${REF}:scripts/lib/products.mjs`);
const fresh = await freshProducts(top);
const report = [];

for (const pkg of PACKAGES.filter((p) => p.npm)) {
  const version = top[pkg.product];
  if (!released.has(pkg.product)) {
    console.log(`::notice::${pkg.label}: на ${REF} ещё не выпускался`);
    continue;
  }
  if (!version) {
    report.push({ pkg, version: '', results: [broken('releases.json', `на ${REF} нет версии`)] });
    continue;
  }
  // A package the ref does not list yet is not part of its release.
  const also = (pkg.npmAlso ?? []).filter((name) => listed.includes(`'${name}'`));
  const checks = [pkg.npm, ...also].map((name) => checkNpm(name, version, also.length ? `npm ${name}` : 'npm'));
  if (pkg.product === 'sdk') {
    checks.push(
      checkPypi(version),
      checkNuget(version),
      checkTag(tags, `v${version}`),
      checkTag(tags, `sdk/go/generated/v${version}`),
      checkGoProxy(version),
      checkJitpack(version),
      checkRelease(`v${version}`, ['openapi.yaml', 'openapi.en.yaml']),
    );
  }
  if (pkg.product === 'n8n') checks.push(checkTag(tags, `n8n-v${version}`), checkRelease(`n8n-v${version}`));
  if (pkg.product === 'mcp') checks.push(checkMcpRegistry(version));
  const results = await Promise.all(checks);
  const flows = [...(workflows[pkg.product] ?? [])];
  if (flows.length !== 1) {
    results.push(broken('workflow публикации', flows.length ? `их несколько: ${flows.join(', ')}` : 'не найден'));
  }
  if (pkg.product === 'sdk') {
    // Without the tags the Go proxy and JitPack have nothing to build: they
    // follow the tags.
    const npmHasIt = results[0].state === 'ok' || results[0].fix === 'dist-tag';
    const tagLacking = results.some((r) => r.what.startsWith('тег ') && r.state === 'missing');
    // npm has a version without its tags only when something other than this
    // flow published it: sdk.yml pushes the tags before any registry.
    if (tagLacking) {
      for (const r of results) {
        if (r.state === 'missing') r.fix = npmHasIt ? 'taken' : 'rerun';
      }
      if (npmHasIt && results[0].state === 'ok') results[0] = missing('npm', 'taken', 'версия без тегов');
    }
  }
  if (fresh.has(pkg.product)) for (const r of results) if (r.state === 'missing') r.state = 'pending';
  report.push({ pkg, version, results, workflow: flows.length === 1 ? flows[0] : null });
}

const mark = { ok: 'ok', missing: 'нет', pending: 'ждёт', unknown: '?', broken: 'проверка сломана' };
const state = (r) => (r.detail && r.state !== 'ok' ? `${mark[r.state]}: ${r.detail}` : mark[r.state]);
for (const { pkg, version, results } of report) {
  console.log(`${pkg.label} ${version}\n  ${results.map((r) => `${r.what}: ${state(r)}`).join('\n  ')}`);
  for (const r of results) {
    const where = `${pkg.label} ${version}, ${r.what}`;
    if (r.state === 'unknown') console.log(`::warning::${where}: не проверено, ${r.detail}`);
    if (r.state === 'pending') console.log(`::notice::${where}: ещё публикуется`);
    if (r.state === 'missing') console.log(`::error::${where}: ${r.detail ?? 'нет'}`);
    if (r.state === 'broken') console.log(`::error::${where}: проверка сломана, ${r.detail}`);
  }
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = report.flatMap(({ pkg, version, results }) =>
    results.map((r) => `| ${pkg.label} ${version} | ${r.what} | ${state(r)} |`),
  );
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    ['## Реестры и releases.json', '', '| Выпуск | Где | |', '|---|---|---|', ...rows, ''].join('\n'),
  );
}

const failing = (entry, s) => entry.results.filter((r) => r.state === s);
const lacking = report.filter((entry) => failing(entry, 'missing').length);
const brokenChecks = report.filter((entry) => failing(entry, 'broken').length);

const name = ({ pkg, version }) => `${NAMES[pkg.product] ?? pkg.label} ${version}`.trim();
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** Russian plural: forms for 1, 2 and 5. */
function plural(n, [one, few, many]) {
  if (n % 10 === 1 && n % 100 !== 11) return one;
  return [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many;
}

// A version that is there but not the latest one: a dist-tag on another
// version, or not the latest server in the MCP Registry.
const notLatest = (r) => r.fix === 'dist-tag' || (r.fix === 'mcp' && r.detail);

/** The first line: what kind of trouble, counted by release. */
function headline() {
  const has = (test) => report.filter((entry) => entry.results.some(test)).length;
  const undelivered = has((r) => r.state === 'missing' && !notLatest(r));
  const behind = has((r) => r.state === 'missing' && notLatest(r));
  const parts = [
    undelivered && `${undelivered} ${plural(undelivered, ['выпуск не дошёл', 'выпуска не дошли', 'выпусков не дошли'])} до реестров`,
    behind && `${behind} ${plural(behind, ['выпуск не последний', 'выпуска не последние', 'выпусков не последние'])} в реестре`,
    brokenChecks.length && 'проверка реестров сломалась',
  ].filter(Boolean);
  return `**${capital(parts.join(', '))}.**`;
}

/** What finishes each kind of mismatch, said to the team. */
function fixText(kind, entry, r) {
  const { pkg, version, workflow } = entry;
  const log = `${JITPACK}/v${version}/build.log`;
  return {
    rerun: workflow && `Допубликует \`gh workflow run ${workflow} --ref main\`.`,
    first: 'Первую версию публикуют по docs/releases.md, раздел «Новый пакет в npm».',
    'dist-tag': `Workflow метку не двигает: её ставит владелец пакета в npm (\`npm dist-tag add ${r.name}@${version} ${r.tag}\`), или опубликованную версию объявляют в releases.json.`,
    taken: `Версию ${version} в npm опубликовал не этот выпуск: workflow её не доделает. В releases.json объявляют следующую версию, docs/releases.md, раздел «Единый источник версии».`,
    go: 'Прокси Go не собирает модуль с тега: проверить коммит тега и go.mod, docs/releases.md, абзац «Коммит R».',
    'jitpack-log': `[Лог сборки Kotlin](${log}).`,
    'jitpack-start': `Сборку Kotlin на JitPack запускает открытие [лога сборки](${log}).`,
    mcp: 'В каталог MCP `server.json` выкладывают вручную: docs/releases.md, раздел «MCP Registry».',
    broken: 'Проверку надо поправить: scripts/check-registries.mjs.',
  }[kind];
}

function line(entry, i) {
  const bad = entry.results.filter((r) => r.state === 'missing' || r.state === 'broken');
  const wrong = bad.filter((r) => r.detail).map((r) => `${r.what}: ${r.detail}`);
  const absent = bad.filter((r) => !r.detail).map((r) => r.what);
  const what = [...wrong, absent.length && `не хватает: ${absent.join(', ')}`].filter(Boolean).join(', ');
  const fixes = [...new Set(bad.map((r) => fixText(r.fix, entry, r)).filter(Boolean))];
  return [`${i + 1}. ${capital(name(entry))}, ${what}.`, ...fixes].join(' ');
}

/** The Pachca message: what did not arrive first, how to finish it second. */
function message() {
  const run = process.env.GITHUB_RUN_ID
    ? `[Запуск проверки](${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID})`
    : null;
  const pending = report.filter((entry) => failing(entry, 'pending').length);
  const unchecked = report.filter((entry) => failing(entry, 'unknown').length);
  const notes = [
    pending.length && `Ещё публикуются: ${pending.map(name).join(', ')}.`,
    unchecked.length &&
      `Не проверено: ${unchecked
        .map((entry) => `${name(entry)} (${failing(entry, 'unknown').map((r) => `${r.what}: ${r.detail}`).join(', ')})`)
        .join(', ')}.`,
  ];
  const bad = report.filter((entry) => lacking.includes(entry) || brokenChecks.includes(entry));
  if (!bad.length) {
    const arrived = report.filter((entry) => !pending.includes(entry) && !unchecked.includes(entry));
    if (!arrived.length && !pending.length && !unchecked.length) return 'Проверять нечего: на main нет выпущенных пакетов.';
    return [arrived.length && `**Выпуски дошли до реестров:** ${arrived.map(name).join(', ')}.`, ...notes, run]
      .filter(Boolean)
      .join('\n');
  }
  return [headline(), ...bad.map(line), ...notes, run].filter(Boolean).join('\n');
}

const text = message();
console.log(`\n${text}`);

if (!report.length) {
  console.log(`::error::на ${REF} нет ни одного выпущенного пакета: проверять нечего`);
  process.exitCode = 1;
}

const alarm = lacking.length || brokenChecks.length;
if (alarm || ANNOUNCE) {
  if (!WEBHOOK) {
    if (!IN_CI) console.log('PACHCA_WEBHOOK_URL is not set: the message is not sent');
  } else {
    // The incoming webhook publishes the `message` field while the bot's
    // template is empty. Its address is a secret: never print it.
    try {
      const res = await fetch(WEBHOOK, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: text }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      // `OK` is the only answer that queues the message: `empty_message` or
      // `syntax_error` come with 200 too when the bot's template is not empty.
      // The answer is a short word, never the address.
      const answer = (await res.text()).trim();
      if (!res.ok || answer !== 'OK') {
        console.log(`::error::Pachca webhook answered ${res.status} ${answer.slice(0, 200)}`);
        process.exitCode = 1;
      }
    } catch (error) {
      console.log(`::error::Pachca webhook did not answer: ${error.name}`);
      process.exitCode = 1;
    }
  }
}

if (alarm) process.exitCode = 1;
