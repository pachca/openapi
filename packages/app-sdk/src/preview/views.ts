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

/**
 * Виды снимков виджета сообщения: ширина карточки вместе с рамкой, высоту задаёт `height` виджета. 380 это карточка в чате,
 * 260 самая узкая: чат рядом с открытым сайдбаром или на телефоне.
 */
export const WIDGET_VIEWS = {
  widget: { width: 380, scale: 2, touch: false, theme: 'light' },
  'widget-dark': { width: 380, scale: 2, touch: false, theme: 'dark' },
  'widget-narrow': { width: 260, scale: 2, touch: false, theme: 'light' },
  'widget-narrow-dark': { width: 260, scale: 2, touch: false, theme: 'dark' },
} as const;

export type ScreenView = keyof typeof VIEWS;
export type WidgetView = keyof typeof WIDGET_VIEWS;
export type View = ScreenView | WidgetView;
export type ViewSpec = (typeof VIEWS)[ScreenView];

/** Без `--view`: обе темы в самой узкой ширине, телефон с касанием и окно. */
export const DEFAULT_VIEWS = ['panel', 'panel-dark', 'phone', 'window'] as const;

/** Без `--view` виджет снимают в обеих ширинах и в тёмной теме. */
export const DEFAULT_WIDGET_VIEWS = ['widget', 'widget-dark', 'widget-narrow'] as const;

/** Все виды по порядку: сначала экраны, потом виджеты. */
export const ALL_VIEWS = [...Object.keys(VIEWS), ...Object.keys(WIDGET_VIEWS)] as View[];

/** Наибольшая высота снимка `--tall` в CSS px. */
export const TALL_CAP = 4000;

export const isWidgetView = (name: string): name is WidgetView => Object.hasOwn(WIDGET_VIEWS, name);
export const isView = (name: string): name is View => Object.hasOwn(VIEWS, name) || isWidgetView(name);

/**
 * Значения `--view` (повтором флага или через запятую, `all` значит все) в порядке `ALL_VIEWS`, без повторов.
 * Без значений `DEFAULT_VIEWS` и `DEFAULT_WIDGET_VIEWS`. Неизвестные имена в `unknown`: это ошибка использования (код 2).
 */
export function parseViews(values: readonly string[] | undefined): { views: View[]; unknown: string[] } {
  const names = (values ?? []).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);
  if (names.length === 0) return { views: [...DEFAULT_VIEWS, ...DEFAULT_WIDGET_VIEWS], unknown: [] };
  const unknown = names.filter((n) => n !== 'all' && !isView(n));
  const all = names.includes('all');
  const views = ALL_VIEWS.filter((v) => all || names.includes(v));
  return { views, unknown: [...new Set(unknown)] };
}
