/**
 * Виды снимков `pachca-app preview --shots` задают размеры окна Пачки, плотность пикселей, касание и тему.
 * Генератор справки сайта читает этот файл (`preview-views`), поэтому здесь нет импортов.
 * 350 и 390 стоят по разные стороны границы набора компонентов (383.98 px). Первая ширина у приложения в сайдбаре,
 * вторая в мобильном приложении Пачки.
 */
export const VIEWS = {
  panel: { width: 350, height: 720, scale: 2, touch: false, theme: 'light' },
  'panel-dark': { width: 350, height: 720, scale: 2, touch: false, theme: 'dark' },
  phone: { width: 390, height: 844, scale: 2, touch: true, theme: 'light' },
  'phone-dark': { width: 390, height: 844, scale: 2, touch: true, theme: 'dark' },
  window: { width: 1100, height: 760, scale: 1, touch: false, theme: 'light' },
  'window-dark': { width: 1100, height: 760, scale: 1, touch: false, theme: 'dark' },
} as const;

export type View = keyof typeof VIEWS;
export type ViewSpec = (typeof VIEWS)[View];

/** Без `--view`: обе темы в самой узкой ширине, телефон с касанием и окно. */
export const DEFAULT_VIEWS = ['panel', 'panel-dark', 'phone', 'window'] as const;

/** Наибольшая высота снимка `--tall` в CSS px. */
export const TALL_CAP = 4000;

export const isView = (name: string): name is View => Object.hasOwn(VIEWS, name);

/**
 * Значения `--view` (повтором флага или через запятую, `all` значит все шесть) в порядке `VIEWS`, без повторов.
 * Без значений `DEFAULT_VIEWS`. Неизвестные имена в `unknown`: это ошибка использования (код 2).
 */
export function parseViews(values: readonly string[] | undefined): { views: View[]; unknown: string[] } {
  const names = (values ?? []).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);
  if (names.length === 0) return { views: [...DEFAULT_VIEWS], unknown: [] };
  const unknown = names.filter((n) => n !== 'all' && !isView(n));
  const all = names.includes('all');
  const views = (Object.keys(VIEWS) as View[]).filter((v) => all || names.includes(v));
  return { views, unknown: [...new Set(unknown)] };
}
