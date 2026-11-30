// Which way a change goes, from the branch a pull request comes from and the
// one it targets. The repository has two long-lived branches: `develop`, where
// every task lands without versions, and `main`, the released state, which
// moves only by promote (a release PR merged into develop) or by a hotfix PR.
// Shared by scripts/pr-route.mjs (the «PR route» check), scripts/release-plan.mjs
// (which base and which rule) and the workflows that ask npm only where a
// version is decided (mcp-manifest.yml).
//
// Routes:
//   hotfix      a PR into main from `hotfix/*` of this repository: the fix and
//               the new version of the products it changes, against main
//   release     a PR into develop from `release/*` of this repository: only the
//               release entries and what repeats them, against main
//   back-merge  a PR into develop from `back-merge/*` of this repository,
//               opened by the release app: main merged into develop after a
//               hotfix, by back-merge.yml
//   task        any other PR into develop, forks included: no versions
//   rejected    any other PR into main, forks included
//   push        not a pull request (a push or a manual run)
//
// Branch names alone decide nothing for a fork: anyone can name a fork branch
// `hotfix/x`, so the routes that skip a check or reach main need the head to be
// a branch of this repository.

export const MAIN = 'main';
export const DEVELOP = 'develop';

/** The release app's user, the author of the back-merge PRs. */
export const RELEASE_BOT = 'pachca-openapi-release[bot]';

/**
 * The route of a change. `event` is the GitHub event name; `base` and `head`
 * are the branch names; `headRepo` and `repo` are `owner/name`, equal for a
 * branch of this repository; `author` is the login of the PR's author.
 */
export function routeOf({ event, base, head, headRepo, repo, author }) {
  if (event !== 'pull_request') return 'push';
  const own = Boolean(headRepo) && headRepo === repo;
  if (base === MAIN) return own && head.startsWith('hotfix/') ? 'hotfix' : 'rejected';
  if (base === DEVELOP) {
    if (own && head.startsWith('release/')) return 'release';
    if (own && head.startsWith('back-merge/') && author === RELEASE_BOT) return 'back-merge';
    return 'task';
  }
  return 'task';
}

/**
 * The route of the current branch outside CI, for the local loop: by the name
 * of the branch it is on. `hasDevelop` says whether origin/develop exists:
 * before it does, every change still goes to main as before. A local
 * back-merge/* branch is the bot's: checked like one.
 */
export function localRoute(branch, hasDevelop) {
  if (branch.startsWith('hotfix/')) return 'hotfix';
  if (branch.startsWith('release/')) return 'release';
  if (branch.startsWith('back-merge/')) return 'back-merge';
  return hasDevelop ? 'task' : 'hotfix';
}

/**
 * What the release plan checks on a route: the base it compares with, and
 * whether the change must declare its releases (`release`) or must declare
 * none (`task`). Null: no release plan (a back-merge only carries main into
 * develop, and its versions are main's).
 */
export function planOf(route) {
  if (route === 'hotfix' || route === 'release' || route === 'rejected' || route === 'push')
    return { base: `origin/${MAIN}`, mode: 'release' };
  if (route === 'task') return { base: `origin/${DEVELOP}`, mode: 'task' };
  return null;
}

/** Whether a version is decided on this route, so the packages may be compared with npm. */
export const decidesVersions = (route) => route === 'hotfix' || route === 'release' || route === 'push';
