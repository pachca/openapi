/**
 * Код, который снимки выполняют внутри страницы: проба «экран успокоился», поиск кнопки для шага и измерения вёрстки.
 * Каждая функция самодостаточна (ничего не берёт снаружи): в страницу она уходит исходным текстом, `fn.toString()`.
 */

/** Прокрутка страницы набора компонентов: ширина внутри неё меряется как ширина экрана. */
export const PAGE_SCROLLERS = ['.pui-page-body'] as const;
/** Сколько DOM должен молчать, чтобы экран считался готовым. */
export const QUIET_MS = 150;
/** Дольше экран не ждём: снимок всё равно делается, в отчёте `unsettled`. */
export const SETTLE_MS = 5000;
/**
 * Загрузка на экране, а DOM молчит столько, ответов в пути нет и пример ничего не держит: она так и останется
 * (запрос со `"skip"`, пример вида загрузки, `List` без строк). Такой экран готов как есть, дальше ждать незачем.
 */
export const LOADING_QUIET_MS = 1000;

export interface Probe {
  ready: boolean;
  /** Код экрана уже отрисовал что-то: страница с модулем, который ещё не тронул DOM, не готова, как бы тихо ни было. */
  started: boolean;
  /** На экране индикатор загрузки, а пример ничего не держит в загрузке нарочно: экран ещё догружается. */
  loading: boolean;
  idle: boolean;
  quiet: boolean;
  /** Сколько миллисекунд DOM уже не менялся. */
  quietFor?: number;
  fonts: boolean;
  images: boolean;
  /** Короткие анимации CSS доиграли: появление спиннера, открытие окна. Бесконечные (вращение) не ждём. Меню или список base-ui
   * с `data-starting-style` или `data-ending-style` ещё открывается или закрывается, даже если его переход не начался. */
  motion: boolean;
}

export type Target = { x: number; y: number } | { candidates: string[] };

export interface Covered {
  kind: 'covered';
  /** `tag.class`, первый класс. */
  element: string;
  text?: string;
}

export interface Offender {
  kind: 'overflow' | 'clipped';
  /** На сколько CSS px элемент выходит за край. */
  px: number;
  /** `tag.class`, первый класс. */
  element: string;
  text?: string;
}

export interface Tall {
  kind: 'tall';
  /** Сколько CSS px не поместилось. */
  px: number;
  /** При такой высоте помещается всё. */
  need: number;
  /** Сколько блоков видно целиком, и сколько их всего. */
  shown: number;
  total: number;
  /** Первый блок, который виден не целиком: `tag.class` и его текст. */
  element: string;
  text?: string;
}

export interface MeasuredWidget {
  problems: (Offender | Tall)[];
  /** Текст, который обрезал предел строк. */
  clamped: string[];
  /** Сколько CSS px внизу осталось пустыми. */
  spare: number;
}

export interface Measured {
  /** `document.documentElement.clientWidth`. */
  width: number;
  /** `(pointer: coarse)` и `(hover: none)` одновременно. */
  touch: boolean;
  problems: (Offender | Covered)[];
  /** Экран без шапки сдвинут вниз под кнопку Пачки в углу: первым стоит блок, который не умеет от неё отступить. */
  shifted?: { px: number; element: string };
  /** Внутренние прокрутки по ширине (доска, переключатель, таблица): заметки. */
  scrollers: string[];
  /** Текст, обрезанный многоточием, как его видно. */
  ellipsis: string[];
  /** Сколько CSS px скрыто ниже: документ или прокрутка страницы, что больше. */
  below: number;
}

/** Анимации длиннее этого не ждём: экран снимается посреди них, как его увидит сотрудник. */
export const MOTION_MS = 2000;

/** Готов ли экран: заглушка Пачки без ответов в пути, шрифты и картинки загружены, DOM молчит `quietMs`, короткие анимации доиграли. */
async function probePage(quietMs: number, motionMs: number): Promise<Probe> {
  const w = window as unknown as Record<string, any>;
  const hook = w.__pachcaPreview;
  let idle = true;
  if (hook && typeof hook.idle === 'function') {
    idle = await Promise.race([
      Promise.resolve()
        .then(() => hook.idle())
        .then(
          () => true,
          () => true,
        ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 200)),
    ]);
  }
  let last: number | undefined = hook && typeof hook.lastMutation === 'number' ? hook.lastMutation : undefined;
  if (last === undefined) {
    if (!w.__pachcaShotMutation) {
      const box = { at: performance.now() };
      w.__pachcaShotMutation = box;
      new MutationObserver(() => {
        box.at = performance.now();
      }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    }
    last = w.__pachcaShotMutation.at as number;
  }
  // Время последней правки DOM: от performance.now() или от Date.now(), смотря как его считает заглушка
  const now = last > 1e11 ? Date.now() : performance.now();
  const inView = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  };
  return {
    ready: document.readyState === 'complete',
    started: !document.querySelector('script[type="module"]') || !hook || hook.mutated !== false,
    loading: !!document.querySelector('.pui-loading, [aria-busy="true"]') && !(hook && typeof hook.held === 'function' && hook.held() > 0),
    idle,
    quiet: now - last >= quietMs,
    quietFor: Math.max(0, Math.round(now - last)),
    fonts: !document.fonts || document.fonts.status === 'loaded',
    images: Array.from(document.images).every((img) => img.complete || (img.loading === 'lazy' && !inView(img))),
    // Всплывающее base-ui стоит прозрачным с data-starting-style до кадра, в котором начнётся появление: на занятой машине
    // этот кадр бывает только по снимку, и меню выходит на нём полупрозрачным
    motion: !document.querySelector('[data-starting-style],[data-ending-style]') && !(typeof document.getAnimations === 'function' ? document.getAnimations() : []).some((a) => {
      // Анимация, которая ещё не стартовала (вкладка не рисовала кадр), держит экран в начальном виде, например прозрачным
      if ((a.playState !== 'running' && !a.pending) || !a.effect) return false;
      const t = a.effect.getComputedTiming();
      const end = Number(t.endTime);
      return Number.isFinite(end) && end <= motionMs && Number(t.localTime ?? 0) < end;
    }),
  };
}

/**
 * Первый видимый элемент с ролью кнопки, ссылки, вкладки, пункта меню, варианта, флажка или переключателя,
 * чьё доступное имя равно подписи: aria-label, иначе текст aria-labelledby, иначе innerText без лишних пробелов
 * (он разделяет блоки карточки пробелом, textContent склеил бы их).
 * Из нескольких подходящих берётся тот, что не закрыт другим слоем. Элемент прокручивается в середину, ответ это его центр.
 * Нет такого: до 15 имён того, что на экране есть, первыми те, где есть слова подписи.
 */
function findTarget(label: string): Target {
  const ROLES = ['button', 'link', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'checkbox', 'radio', 'switch', 'combobox', 'textbox', 'searchbox'];
  const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
  const roleOf = (el: Element): string | null => {
    const explicit = norm(el.getAttribute('role')).split(' ')[0];
    if (explicit) return ROLES.includes(explicit) ? explicit : null;
    const tag = el.localName;
    if (tag === 'button' || tag === 'summary') return 'button';
    if ((tag === 'a' || tag === 'area') && el.hasAttribute('href')) return 'link';
    if (tag === 'option') return 'option';
    if (tag === 'input') {
      const type = (el.getAttribute('type') ?? 'text').toLowerCase();
      if (type === 'button' || type === 'submit' || type === 'reset' || type === 'image') return 'button';
      if (type === 'checkbox' || type === 'radio') return type;
      return type === 'hidden' || type === 'file' ? null : 'textbox';
    }
    if (tag === 'textarea' || tag === 'select') return 'textbox';
    return null;
  };
  const nameOf = (el: Element): string => {
    const aria = norm(el.getAttribute('aria-label'));
    if (aria) return aria;
    const ids = norm(el.getAttribute('aria-labelledby')).split(' ').filter(Boolean);
    if (ids.length) {
      const text = norm(ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' '));
      if (text) return text;
    }
    // Поле и список открывают по подписи: значение внутри меняется, а подпись та же, что видит сотрудник
    if (el.localName === 'textarea' || el.localName === 'select' || (roleOf(el) === 'combobox' && el.localName === 'button')) {
      const label = norm(Array.from((el as HTMLButtonElement).labels ?? []).map((l) => l.textContent).join(' '));
      if (label) return label;
    }
    if (el instanceof HTMLInputElement) {
      if (el.type === 'image') return norm(el.alt);
      if (el.type === 'button' || el.type === 'submit' || el.type === 'reset') return norm(el.value);
      return norm(Array.from(el.labels ?? []).map((l) => l.textContent).join(' '));
    }
    return norm((el as HTMLElement).innerText ?? el.textContent);
  };
  // Вкладку, вариант и кнопку со счётчиком («Уведомления, новых: 2») называют и без числа: оно меняется вместе с примерами
  const COUNTS = '.pui-tab-count, .pui-counter, .pui-notifications-new';
  const labelOf = (el: Element): string | null => {
    const count = el.querySelector(COUNTS);
    if (!count) return null;
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll(COUNTS).forEach((n) => n.remove());
    return norm(copy.textContent);
  };
  const visible = (el: Element): boolean => {
    if (el.closest('[inert],[aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    if (getComputedStyle(el).visibility !== 'visible') return false;
    // Свою прозрачную радиокнопку или флажок кладут поверх подписи: нажимается он, а виден по подписи
    const hidden = el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox');
    for (let n: Element | null = hidden ? el.parentElement : el; n; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return false;
    return true;
  };
  const centre = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const onTop = (el: Element) => {
    const { x, y } = centre(el);
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    const hit = document.elementFromPoint(x, y);
    return !!hit && (hit === el || el.contains(hit));
  };
  const names: string[] = [];
  const found: Element[] = [];
  for (const el of Array.from(document.querySelectorAll('*'))) {
    if (!roleOf(el) || !visible(el)) continue;
    const name = nameOf(el);
    if (name === label || labelOf(el) === label) found.push(el);
    else if (name && !names.includes(name)) names.push(name);
  }
  if (!found.length) {
    const words = label.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const close = (name: string) => words.filter((w) => name.toLowerCase().includes(w)).length;
    return { candidates: names.map((name, i) => ({ name, i, n: close(name) })).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 15).map((x) => x.name) };
  }
  const el = found.find(onTop) ?? found[0]!;
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  return centre(el);
}

/**
 * Вёрстка шире экрана. Ширина экрана W = clientWidth документа, внутри прокрутки страницы (`scrollers`) её видимая ширина.
 * `overflow`: документ или прокрутка страницы прокручивается по ширине. `clipped`: элемент за краем, но прокрутки нет
 * (body с overflow-x: hidden, fixed за экраном). Элементы во внутренней прокрутке или обрезке (overflow-x не visible)
 * не считаются: прокрутки это заметки. Видимыми не считаются visibility: hidden, opacity: 0, inert, aria-hidden и пустые
 * рамки. Называются самые внешние нарушители (родитель сам не выходит за край), до трёх на вид, крупные первыми.
 */
function measurePage(scrollerSelectors: string[]): Measured {
  const de = document.documentElement;
  const se = (document.scrollingElement as HTMLElement | null) ?? de;
  const W = de.clientWidth;
  const pages = new Set<Element>();
  for (const sel of scrollerSelectors) document.querySelectorAll(sel).forEach((el) => pages.add(el));
  const describe = (el: Element) => {
    const cls = (el.getAttribute('class') ?? '').trim().split(/\s+/)[0];
    return cls ? `${el.localName}.${cls}` : el.localName;
  };
  // innerText разделяет блоки пробелом («Декабрь 2026 Отпуск»), у SVG его нет
  const textOf = (el: Element) => {
    const t = ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
    return t.length > 40 ? `${t.slice(0, 39).trimEnd()}…` : t;
  };
  const SKIP = ['script', 'style', 'template', 'noscript', 'link', 'meta', 'title', 'br', 'wbr'];
  interface Ctx {
    hidden: boolean;
    contained: boolean;
    page: Element | null;
    pass: boolean;
  }
  const root: Ctx = { hidden: false, contained: false, page: null, pass: false };
  const ctxs = new Map<Element, Ctx>();
  const edges = new Map<Element, { left: number; right: number }>();
  const edgeOf = (page: Element | null) => {
    if (!page) return { left: 0, right: W };
    let e = edges.get(page);
    if (!e) {
      const left = page.getBoundingClientRect().left + page.clientLeft;
      e = { left, right: left + page.clientWidth };
      edges.set(page, e);
    }
    return e;
  };
  const hits: { el: Element; px: number; page: Element | null }[] = [];
  const scrollers: string[] = [];
  const ellipsis: string[] = [];

  for (const el of Array.from(document.body ? document.body.querySelectorAll('*') : [])) {
    const parent = el.parentElement;
    const pc = (parent && ctxs.get(parent)) || root;
    if (SKIP.includes(el.localName)) {
      ctxs.set(el, { ...pc, pass: false });
      continue;
    }
    const cs = getComputedStyle(el);
    const hidden = pc.hidden || el.hasAttribute('inert') || el.getAttribute('aria-hidden') === 'true' || cs.opacity === '0';
    const r = el.getBoundingClientRect();
    const visible = !hidden && cs.visibility === 'visible' && r.width > 0 && r.height > 0;
    const edge = edgeOf(pc.page);
    // Координаты без прокрутки по ширине: шаг мог прокрутить страницу к кнопке, ширина от этого не меняется
    const sx = pc.page ? pc.page.scrollLeft : se.scrollLeft;
    const left = r.left + sx;
    const right = r.right + sx;
    const pass = visible && !pc.contained && (right > edge.right + 1 || left < edge.left - 1);
    if (pass && !pc.pass) hits.push({ el, px: Math.round(Math.max(right - edge.right, edge.left - left)), page: pc.page });
    const ox = cs.overflowX;
    const isPage = pages.has(el);
    ctxs.set(el, { hidden, contained: pc.contained || (!isPage && ox !== 'visible'), page: isPage ? el : pc.page, pass });
    if (!visible) continue;
    // Вкладки при тесноте прокручиваются сами и держат выбранную на виду: замечать нечего
    if (!isPage && !el.matches('.pui-tabs-list, .pui-segments') && (ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) {
      const d = describe(el);
      if (scrollers.length < 3 && !scrollers.includes(d)) scrollers.push(d);
    }
    if (cs.textOverflow === 'ellipsis' && ox !== 'visible' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth && ellipsis.length < 3) {
      const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      const shown = `${t.slice(0, Math.max(1, Math.floor((t.length * el.clientWidth) / el.scrollWidth) - 1)).trimEnd()}…`;
      if (t && !ellipsis.includes(shown)) ellipsis.push(shown);
    }
  }

  // body { overflow-x: hidden } переходит на окно, если у html visible: тогда документ не прокручивается, а обрезает
  const viewportX = getComputedStyle(de).overflowX !== 'visible' ? getComputedStyle(de).overflowX : document.body ? getComputedStyle(document.body).overflowX : 'visible';
  const docOver = viewportX === 'hidden' || viewportX === 'clip' ? 0 : se.scrollWidth - W;
  const pageOver = new Map<Element, number>();
  for (const p of pages) {
    const c = ctxs.get(p);
    if (c && !c.hidden && p.scrollWidth > p.clientWidth + 1) pageOver.set(p, p.scrollWidth - p.clientWidth);
  }
  const over: Offender[] = [];
  const clipped: Offender[] = [];
  for (const h of hits) {
    const text = textOf(h.el);
    const o = text ? { px: h.px, element: describe(h.el), text } : { px: h.px, element: describe(h.el) };
    if (h.page ? pageOver.has(h.page) : docOver > 1) over.push({ kind: 'overflow', ...o });
    else clipped.push({ kind: 'clipped', ...o });
  }
  if (docOver > 1 && !hits.some((h) => !h.page)) over.push({ kind: 'overflow', px: Math.round(docOver), element: 'html' });
  for (const [p, px] of pageOver) if (!hits.some((h) => h.page === p)) over.push({ kind: 'overflow', px: Math.round(px), element: describe(p) });
  const top = (list: Offender[]) => list.map((o, i) => ({ o, i })).sort((a, b) => b.o.px - a.o.px || a.i - b.i).slice(0, 3).map((x) => x.o);

  // Кнопка Пачки поверх угла (`--pachca-controls-*` на html): кнопка или ссылка приложения под ней не нажимается
  const covered: Covered[] = [];
  const px = (name: string) => parseFloat(getComputedStyle(de).getPropertyValue(`--pachca-controls-${name}`));
  const zone = { top: px('top'), right: W - px('right'), width: px('width'), height: px('height') };
  if ([zone.top, zone.right, zone.width, zone.height].every(Number.isFinite) && zone.width > 0 && zone.height > 0) {
    const z = { left: zone.right - zone.width, right: zone.right, top: zone.top, bottom: zone.top + zone.height };
    // Пункты открытого меню и списка (tabindex -1) тоже: всплывающее под углом не нажать
    const ACTIVE = 'a[href],button,input:not([type="hidden"]),select,textarea,summary,[role="button"],[role="link"],[role="tab"],[role="checkbox"],[role="switch"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[tabindex]:not([tabindex="-1"])';
    for (const el of Array.from(document.querySelectorAll(ACTIVE))) {
      if (covered.length >= 3) break;
      if (el.closest('[data-pachca-preview-controls],[inert],[aria-hidden="true"]') || el.parentElement?.closest(ACTIVE)) continue;
      const r = el.getBoundingClientRect();
      const left = Math.max(r.left, z.left);
      const right = Math.min(r.right, z.right);
      const top = Math.max(r.top, z.top);
      const bottom = Math.min(r.bottom, z.bottom);
      if (right - left < 2 || bottom - top < 2) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility !== 'visible' || cs.opacity === '0') continue;
      // Под окном или затемнением кнопка и так не нажимается: считается только та, что сверху
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      if (!hit || !(el === hit || el.contains(hit))) continue;
      const text = (el.getAttribute('aria-label') ?? '').trim() || textOf(el);
      covered.push(text ? { kind: 'covered', element: describe(el), text } : { kind: 'covered', element: describe(el) });
    }
    // И текст: заголовок или подпись под кнопкой не прочитать
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node && covered.length < 3; node = texts.nextNode()) {
      const el = node.parentElement;
      if (!el || !node.textContent?.trim() || SKIP.includes(el.localName)) continue;
      if (el.closest('[data-pachca-preview-controls],[inert],[aria-hidden="true"]') || el.closest(ACTIVE)) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility !== 'visible' || cs.opacity === '0') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects())) {
        const left = Math.max(r.left, z.left);
        const right = Math.min(r.right, z.right);
        const top = Math.max(r.top, z.top);
        const bottom = Math.min(r.bottom, z.bottom);
        if (right - left < 2 || bottom - top < 2) continue;
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
        if (!hit || !(el === hit || el.contains(hit))) continue;
        covered.push({ kind: 'covered', element: describe(el), text: textOf(el) });
        break;
      }
    }
  }

  // Экран без шапки, который начинается ниже кнопки Пачки: пустая полоса сверху. Пустое состояние и загрузка стоят по центру, их не называем
  let shifted: Measured['shifted'];
  let column = document.querySelector('.pui-page:not(.pui-page-inside) > .pui-page-body > .pui-page-column');
  if (column && Number.isFinite(zone.height) && zone.height > 0 && !column.closest('.pui-page')?.querySelector(':scope > .pui-page-head')) {
    const style = getComputedStyle(column);
    const gap = Math.round(parseFloat(style.paddingTop) - parseFloat(style.paddingLeft));
    let first = column.firstElementChild;
    while (first?.matches('.pui-page-inside')) {
      column = first.querySelector(':scope > .pui-page-body > .pui-page-column');
      first = column?.firstElementChild ?? null;
    }
    if (gap > 0 && first && !first.matches('.pui-empty, .pui-loading')) shifted = { px: gap, element: describe(first) };
  }

  let below = se.scrollHeight - se.clientHeight;
  for (const p of pages) {
    const c = ctxs.get(p);
    if (c && !c.hidden) below = Math.max(below, p.scrollHeight - p.clientHeight);
  }
  // Открытая панель или окно прокручивается само: экран под ним уже не считается
  const layers = Array.from(document.querySelectorAll('.pui-sheet-body, .pui-dialog-body')).filter((el) => ctxs.get(el)?.hidden === false);
  if (layers.length) below = Math.max(...layers.map((el) => el.scrollHeight - el.clientHeight));
  return {
    width: W,
    touch: matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches,
    problems: [...top(over), ...top(clipped), ...covered],
    shifted,
    scrollers,
    ellipsis,
    // Пиксель на округлении дробных высот не прокрутка, как и у ширины выше
    below: below > 1 ? Math.round(below) : 0,
  };
}

/**
 * Виджет в карточке `#widget`: помещаются ли блоки по высоте и ширине. Прокрутки в чате нет, поэтому всё, что ниже нижнего отступа,
 * сотрудник не увидит.
 */
function measureWidgetPage(): MeasuredWidget {
  const card = document.getElementById('widget');
  const root = card?.querySelector('.pui-widget');
  if (!card || !root) return { problems: [], clamped: [], spare: 0 };
  const cs = getComputedStyle(card);
  const box = card.getBoundingClientRect();
  const bottom = box.bottom - parseFloat(cs.borderBottomWidth) - parseFloat(cs.paddingBottom);
  const right = box.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
  const describe = (el: Element) => {
    const cls = (el.getAttribute('class') ?? '').trim().split(/\s+/)[0];
    return cls ? `${el.localName}.${cls}` : el.localName;
  };
  const textOf = (el: Element) => {
    const t = ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
    return t.length > 40 ? `${t.slice(0, 39).trimEnd()}…` : t;
  };
  const named = (el: Element) => {
    const text = textOf(el);
    return text ? { element: describe(el), text } : { element: describe(el) };
  };
  const blocks = Array.from(root.children);
  const problems: (Offender | Tall)[] = [];
  const low = Math.max(bottom, ...blocks.map((b) => b.getBoundingClientRect().bottom));
  const over = Math.ceil(low - bottom - 0.5);
  if (over > 0) {
    const first = blocks.findIndex((b) => b.getBoundingClientRect().bottom > bottom + 0.5);
    problems.push({ kind: 'tall', px: over, need: Math.round(box.height) + over, shown: first, total: blocks.length, ...named(blocks[first]!) });
  }
  const clamped: string[] = [];
  let wide: { el: Element; px: number } | undefined;
  for (const el of Array.from(root.querySelectorAll('*'))) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1 || s.visibility !== 'visible') continue; // подписи для экранного диктора не видны
    if (el instanceof HTMLElement && s.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1 && clamped.length < 3) clamped.push(textOf(el));
    const px = Math.round(r.right - right);
    if (px > 1 && !el.closest('svg')?.parentElement?.closest('.pui-spark') && (!wide || px > wide.px)) wide = { el, px };
  }
  if (wide) problems.push({ kind: 'clipped', px: wide.px, ...named(wide.el) });
  const end = Math.max(0, ...blocks.map((b) => b.getBoundingClientRect().bottom));
  return { problems, clamped, spare: blocks.length ? Math.max(0, Math.round(bottom - end)) : 0 };
}

const call = (fn: (...args: never[]) => unknown, ...args: unknown[]) => `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(', ')})`;

export const probeExpression = (quietMs: number = QUIET_MS): string => call(probePage, quietMs, MOTION_MS);
export const targetExpression = (label: string): string => call(findTarget, label);
export const measureExpression = (scrollers: readonly string[] = PAGE_SCROLLERS): string => call(measurePage, [...scrollers]);

export const MEASURE_WIDGET_EXPRESSION = call(measureWidgetPage);

/** Касание включилось: `(pointer: coarse)` и `(hover: none)`. */
export const TOUCH_EXPRESSION = `matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches`;

/** События заглушки Пачки (`window.__pachcaPreview.events`) копией JSON. */
export const EVENTS_EXPRESSION = `(() => { const p = window.__pachcaPreview; try { return JSON.parse(JSON.stringify((p && p.events) || [])); } catch { return []; } })()`;
