#!/usr/bin/env node
//
// The «PR route» check: which way a pull request goes (scripts/lib/route.mjs)
// and whether it may go there. Prints `route`, `plan_base`, `plan_mode` and
// `against_npm` as GITHUB_OUTPUT lines, so the jobs that follow pick the right
// release plan and ask npm only where a version is decided.
//
// Fails when:
//   - a PR into main does not come from `hotfix/*` of this repository: tasks
//     go to develop, and main moves only by promote or a hotfix;
//   - a hotfix branch starts from develop rather than main: it would carry
//     develop's unreleased work into main past the release PR;
//   - a release PR (`release/*` into develop) does not contain main: a hotfix
//     landed on main and its back-merge is not in develop yet, so the plan
//     would compare with a stale main and could reuse a version the hotfix
//     already took.
//
// In GitHub Actions the event comes from the environment (pass the head ref
// through `env:`, never inline it in a script: a branch name is untrusted
// input). Outside CI the route is that of the current branch.
//
// Usage: node scripts/pr-route.mjs [--check] >> "$GITHUB_OUTPUT"

import { execFileSync, spawnSync } from 'node:child_process';
import { DEVELOP, MAIN, decidesVersions, localRoute, planOf, routeOf } from './lib/route.mjs';
import { NOT_FETCHED, developState } from './lib/develop.mjs';

const check = process.argv.includes('--check');
const git = (...args) => spawnSync('git', args, { encoding: 'utf-8' });

const inCi = Boolean(process.env.GITHUB_ACTIONS);
let route;
if (inCi) {
  route = routeOf({
    event: process.env.GITHUB_EVENT_NAME,
    base: process.env.BASE_REF ?? '',
    head: process.env.HEAD_REF ?? '',
    headRepo: process.env.HEAD_REPO ?? '',
    repo: process.env.GITHUB_REPOSITORY ?? '',
    author: process.env.AUTHOR ?? '',
  });
} else {
  const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf-8' }).trim();
  const develop = developState();
  if (develop === 'remote-only') {
    console.error(`[pr-route] ${NOT_FETCHED}`);
    process.exit(1);
  }
  route = localRoute(branch, develop === 'fetched');
}

const plan = planOf(route);
console.log(`route=${route}`);
console.log(`plan_base=${plan?.base ?? ''}`);
console.log(`plan_mode=${plan?.mode ?? ''}`);
console.log(`against_npm=${decidesVersions(route)}`);

if (!check) process.exit(0);

if (route === 'rejected') {
  console.error(
    `[pr-route] A pull request into ${MAIN} comes only from a hotfix/* branch of this repository: ` +
      `${MAIN} is the released state. A task goes into ${DEVELOP}: ` +
      `gh pr edit <number> --base ${DEVELOP}, then close and reopen the pull request ` +
      `(or push a commit) so the checks run again against ${DEVELOP}. ` +
      `For a fix that must ship now, branch hotfix/<name> from origin/${MAIN} (docs/releases.md, «Ветки и релиз»).`,
  );
  process.exit(1);
}

if (route === 'hotfix' && git('rev-parse', '--verify', '--quiet', `origin/${DEVELOP}`).status === 0) {
  // Started from main: the point where it left develop's history is in main.
  const fork = git('merge-base', `origin/${DEVELOP}`, 'HEAD').stdout.trim();
  const fromMain = fork ? git('merge-base', '--is-ancestor', fork, `origin/${MAIN}`).status : 1;
  if (fromMain === 1) {
    console.error(
      `[pr-route] This hotfix branch carries commits of ${DEVELOP} that ${MAIN} lacks: a hotfix starts from ` +
        `origin/${MAIN}, or it ships unreleased work past the release PR. Move only your commits: ` +
        `git rebase --onto origin/${MAIN} origin/${DEVELOP} <branch>.`,
    );
    process.exit(1);
  }
  if (fromMain !== 0) {
    console.error(`[pr-route] git merge-base failed (exit ${fromMain}): is the history fetched (fetch-depth: 0)?`);
    process.exit(1);
  }
}

if (route === 'release') {
  git('fetch', '--no-tags', '--quiet', 'origin', MAIN);
  const ancestor = git('merge-base', '--is-ancestor', `origin/${MAIN}`, 'HEAD').status;
  if (ancestor === 1) {
    console.error(
      `[pr-route] origin/${MAIN} is not in this release branch: a hotfix landed on ${MAIN} and its ` +
        `back-merge is not in ${DEVELOP} yet. Merge the back-merge pull request into ${DEVELOP}, ` +
        `then update this branch: the release plan must compare with the ${MAIN} that is out.`,
    );
    process.exit(1);
  }
  if (ancestor !== 0) {
    console.error(`[pr-route] git merge-base failed (exit ${ancestor}): is the history fetched (fetch-depth: 0)?`);
    process.exit(1);
  }
}

console.error(`[pr-route] route: ${route}`);
