// Код объявления по его записи в app.json: как его пишет автор. Общий для сценариев declarations.json и rights.json.
import type { BuiltFunction, BuiltHandler } from '../src/app.ts';
import type { BuiltAppsDecl } from '../src/apps.ts';

/** `{ metabase: { user: ["reports.sql"] } }` ссылками: `{ user: [metabaseApp.reports.sql] }`. */
function appRefs(apps: BuiltAppsDecl): string {
  const side = (as: 'user' | 'bot') => Object.entries(apps).flatMap(([name, sides]) => (sides[as] ?? []).map((fn) => `${name}App.${fn}`));
  return `{ ${(['user', 'bot'] as const).filter((as) => Object.values(apps).some((a) => a[as])).map((as) => `${as}: [${side(as).join(', ')}]`).join(', ')} }`;
}

/** Поля объявления через запятую: настройки вебхука прямо в объявлении, аудитории по имени, `returns` и `args` значением `v`. */
// Поля явно, как их пишет автор: spread линтер запрещает, а проверку лишних полей TypeScript делает только у литерала
export function declarationFields(f: BuiltFunction | BuiltHandler, result: string): string {
  const { kind, webhook, audiences, returns, args: _, apps, steps, ...plain } = f as BuiltFunction;
  const signature = webhook?.signature && { from: 'custom', ...webhook.signature };
  return [
    ...Object.entries({ ...plain, ...webhook, ...(signature ? { signature } : {}) }).map(([k, v]) => `${k}: ${JSON.stringify(v)}`),
    ...(audiences ? [`audiences: [${audiences.join(', ')}]`] : []),
    ...(returns ? ['returns: v.number()'] : []),
    ...(apps ? [`apps: ${appRefs(apps)}`] : []),
    ...(steps ? [`steps: { ${Object.entries(steps).map(([name, step]) => `${JSON.stringify(name)}: { ${declarationFields(step, result)}, args: {}, handler: async () => ${result} }`).join(', ')} }`] : []),
  ].join(', ');
}

/** Объявление целиком, обработчик подставляет вызывающий. `args` нет у вебхука и события: их даёт платформа. */
export function declarationCode(f: BuiltFunction, handler: string, result: string): string {
  const args = f.kind === 'webhook' || f.kind === 'pachcaEvent' ? '' : 'args: {}, ';
  return `${f.kind}({ ${declarationFields(f, result)}, ${args}handler: ${handler} })`;
}
