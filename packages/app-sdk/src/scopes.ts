import known from './generated/scopes.json' with { type: 'json' };

const forApps: Readonly<Record<string, boolean>> = known;

/** Права на функции других приложений: их выводит из `apps` платформа, в `pachca` их не пишут, а в контракте соседа они бывают. */
const APP_FUNCTION_SCOPES: ReadonlySet<string> = new Set(['app_functions:read', 'app_functions:use']);

/** Скоупы из контракта другого приложения, которые этому приложению не выдадут. */
export const deniedContractScopes = (scopes: readonly string[] | undefined): string[] =>
  (scopes ?? []).filter((sc) => !(Object.hasOwn(forApps, sc) && forApps[sc]) && !APP_FUNCTION_SCOPES.has(sc));

export function scopeProblems(pachca: { bot?: readonly string[]; user?: readonly string[] } | undefined): string[] {
  const problems: string[] = [];
  for (const side of ['bot', 'user'] as const) {
    for (const sc of pachca?.[side] ?? []) {
      if (forApps[sc]) continue;
      if (sc in forApps) {
        problems.push(`pachca.${side}: скоуп ${sc} не выдаётся приложениям`);
        continue;
      }
      const area = sc.split(':')[0];
      const near = Object.keys(forApps).filter((k) => forApps[k] && (k.split(':')[0] === area || k.split(':')[0] === `${area}s`));
      problems.push(`pachca.${side}: скоупа ${sc} нет в API Пачки${near.length ? ` (есть ${near.join(', ')})` : ''}`);
    }
  }
  return problems;
}
