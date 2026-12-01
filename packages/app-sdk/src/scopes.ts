import known from './generated/scopes.json' with { type: 'json' };

const forApps: Readonly<Record<string, boolean>> = known;

export function scopeProblems(pachca: { bot?: readonly string[]; user?: readonly string[] } | undefined): string[] {
  const problems: string[] = [];
  for (const side of ['bot', 'user'] as const) {
    for (const sc of pachca?.[side] ?? []) {
      if (forApps[sc]) continue;
      if (sc in forApps) {
        problems.push(`manifest.pachca.${side}: скоуп ${sc} не выдаётся приложениям`);
        continue;
      }
      const area = sc.split(':')[0];
      const near = Object.keys(forApps).filter((k) => forApps[k] && (k.split(':')[0] === area || k.split(':')[0] === `${area}s`));
      problems.push(`manifest.pachca.${side}: скоупа ${sc} нет в API Пачки${near.length ? ` (есть ${near.join(', ')})` : ''}`);
    }
  }
  return problems;
}
