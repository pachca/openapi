import known from './generated/scopes.json' with { type: 'json' };

const forApps: Readonly<Record<string, boolean>> = known;

/** Скоупы не из API Пачки и те, что приложениям не выдаются. `at` называет место в коде. */
export function listProblems(at: string, scopes: readonly string[] | undefined): string[] {
  const problems: string[] = [];
  for (const sc of scopes ?? []) {
    if (forApps[sc]) continue;
    if (sc in forApps) {
      problems.push(`${at}: скоуп ${sc} не выдаётся приложениям`);
      continue;
    }
    const area = sc.split(':')[0];
    const near = Object.keys(forApps).filter((k) => forApps[k] && (k.split(':')[0] === area || k.split(':')[0] === `${area}s`));
    problems.push(`${at}: скоупа ${sc} нет в API Пачки${near.length ? ` (есть ${near.join(', ')})` : ''}`);
  }
  return problems;
}

/** Скоупы бота приложения и сотрудника. У подключённых ботов каталог сверяют по `bot()`, а `pachca.as` по скоупам бота. */
export function scopeProblems(pachca: { bot?: readonly string[]; user?: readonly string[] } | undefined): string[] {
  return (['bot', 'user'] as const).flatMap((side) => listProblems(`pachca.${side}`, pachca?.[side]));
}
