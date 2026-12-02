/** Флаги `npm create @pachca/app`: их читают `bin.ts` и проверка страниц «Приложения» (`apps/docs/scripts/check-apps.ts`). */
export const OPTIONS = {
  name: { type: 'string' },
  from: { type: 'string' },
  list: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} as const;
