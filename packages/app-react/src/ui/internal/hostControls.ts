// Кнопка Пачки поверх правого верхнего угла приложения: иконка приложения со стрелкой вниз, в её меню действия с приложением и
// «Закрыть приложение». Пачка в браузере и на компьютере передаёт её место параметром адреса `controls=сверху,справа,ширина,высота`
// в CSS px (сейчас 12,20,60,36), мобильные приложения кнопку поверх не рисуют. Параметр читается при
// загрузке модуля, пока роутер приложения не сменил адрес, и уходит переменными `--pachca-controls-*` и атрибутом
// `data-pachca-controls` на `<html>`. Если их уже поставила Пачка или просмотр, ничего не меняется. По ним шапка экрана,
// шапка панели и окно на узком экране оставляют угол свободным (00-tokens.css), а всплывающие панели и подсказки под угол
// не встают (`popupPadding`, `hostCorner`). Нет атрибута: ничего не оставляется.

const NAMES = ["top", "right", "width", "height"] as const;

/** Место кнопки Пачки в углу из параметра `controls`: сверху, справа, ширина и высота в пикселях. Неверное значение даёт `null`. @internal */
export function parseControls(value: string | null | undefined): [number, number, number, number] | null {
  if (!value) return null;
  const parts = value.split(",");
  if (parts.length !== 4) return null;
  const n = parts.map((p) => (p.trim() === "" ? NaN : Number(p)));
  if (n.some((v) => !Number.isFinite(v) || v < 0 || v > 400)) return null;
  return n[2]! > 0 && n[3]! > 0 ? (n as [number, number, number, number]) : null;
}

/** @internal */
export function applyHostControls(doc: Document | undefined = globalThis.document): void {
  if (!doc?.documentElement) return;
  const html = doc.documentElement;
  if (html.hasAttribute("data-pachca-controls")) return;
  let value: string | null = null;
  try {
    value = new URLSearchParams(doc.location?.search ?? "").get("controls");
  } catch {
    return;
  }
  const c = parseControls(value);
  if (!c) return;
  NAMES.forEach((name, i) => html.style.setProperty(`--pachca-controls-${name}`, `${c[i]}px`));
  html.setAttribute("data-pachca-controls", "");
}

applyHostControls();

/** Кнопка Пачки в углу в координатах окна с запасом 8 px: правее `left` и выше `bottom` всплывающее не встаёт. `null`, когда кнопки нет: мобильные приложения Пачки, вид телефона в просмотре. @internal */
export function hostCorner(doc: Document | undefined = globalThis.document): { left: number; bottom: number } | null {
  const html = doc?.documentElement;
  if (!html?.hasAttribute("data-pachca-controls")) return null;
  // applyHostControls и просмотр ставят переменные прямо в style: getComputedStyle только запасной путь
  let computed: CSSStyleDeclaration | undefined;
  const read = (name: (typeof NAMES)[number]) => {
    const prop = `--pachca-controls-${name}`;
    return parseFloat(html.style.getPropertyValue(prop) || (computed ??= getComputedStyle(html)).getPropertyValue(prop));
  };
  const [top, right, width, height] = NAMES.map(read) as [number, number, number, number];
  if (![top, right, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  return { left: (doc!.defaultView?.innerWidth ?? 0) - right - width - 8, bottom: top + height + 8 };
}

/** Отступ всплывающей панели от краёв окна: `edge` со всех сторон, а сверху до низа кнопки Пачки в углу с запасом, если она есть. Панель, которой над элементом тесно, открывается под ним. @internal */
export function popupPadding(edge = 8): number | { top: number; right: number; bottom: number; left: number } {
  const corner = hostCorner();
  return corner ? { top: Math.max(edge, corner.bottom), right: edge, bottom: edge, left: edge } : edge;
}
