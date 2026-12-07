// Кнопки Пачки «⋯ ✕» поверх правого верхнего угла приложения. Веб Пачки передаёт их место параметром адреса
// `controls=сверху,справа,ширина,высота` в CSS px, мобильные приложения кнопок поверх не рисуют. Параметр читается при
// загрузке модуля, пока роутер приложения не сменил адрес, и уходит переменными `--pachca-controls-*` и атрибутом
// `data-pachca-controls` на `<html>`. Если их уже поставила Пачка или просмотр, ничего не меняется. По ним шапка экрана,
// шапка панели и окно на узком экране оставляют угол свободным (00-tokens.css).

const NAMES = ["top", "right", "width", "height"] as const;

/** Четыре неотрицательных числа через запятую, не больше 400 каждое, ширина и высота больше нуля. Иначе `null`. */
export function parseControls(value: string | null | undefined): [number, number, number, number] | null {
  if (!value) return null;
  const parts = value.split(",");
  if (parts.length !== 4) return null;
  const n = parts.map((p) => (p.trim() === "" ? NaN : Number(p)));
  if (n.some((v) => !Number.isFinite(v) || v < 0 || v > 400)) return null;
  return n[2]! > 0 && n[3]! > 0 ? (n as [number, number, number, number]) : null;
}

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
