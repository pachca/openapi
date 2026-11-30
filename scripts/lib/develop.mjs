// Whether the develop branch is there for the local loop: `fetched` (the local
// ref origin/develop exists), `remote-only` (it exists on origin but was never
// fetched here) or `none` (it does not exist yet). The scripts that pick a rule
// by the branch stop on `remote-only`: without the ref they would check a task
// against main, as a release.

import { spawnSync } from 'node:child_process';

export function developState() {
  if (spawnSync('git', ['rev-parse', '--verify', '--quiet', 'origin/develop']).status === 0) return 'fetched';
  const remote = spawnSync('git', ['ls-remote', '--exit-code', '--heads', 'origin', 'develop'], { timeout: 15000 });
  return remote.status === 0 ? 'remote-only' : 'none';
}

export const NOT_FETCHED =
  'origin/develop exists on the remote but is not fetched here: run `git fetch origin develop` and rerun.';
