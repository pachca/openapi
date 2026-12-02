// Приложение живёт во фрейме без allow="clipboard-write": navigator.clipboard там отказывает,
// а копирование командой внутри нажатия работает. Поэтому сначала команда, потом буфер обмена браузера.

/**
 * Скопировать текст. Звать прямо в обработчике нажатия: команда копирования работает только в нём.
 * `near` это нажатая кнопка: временное поле встаёт рядом с ней, внутри того же окна, чтобы окно не забрало фокус.
 */
export function copyText(text: string, near: Element | null): Promise<void> {
  if (byCommand(text, near)) return Promise.resolve();
  const failed = () => Promise.reject(new Error("Не удалось скопировать"));
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return failed();
  return navigator.clipboard.writeText(text).catch(failed);
}

function byCommand(text: string, near: Element | null): boolean {
  if (typeof document.execCommand !== "function") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  area.tabIndex = -1;
  area.setAttribute("aria-hidden", "true");
  // 16 px, чтобы iOS не увеличивал страницу при выделении
  area.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none;font-size:16px";
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const selection = document.getSelection();
  const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i)) : [];
  const place = near?.isConnected && near.parentElement ? near.parentElement : document.body;
  place.append(area);
  let done = false;
  try {
    area.focus({ preventScroll: true });
    area.select();
    area.setSelectionRange(0, text.length);
    done = document.execCommand("copy");
  } catch {
    done = false;
  }
  area.remove();
  if (before && before.isConnected && document.activeElement !== before) before.focus({ preventScroll: true });
  if (selection && ranges.length > 0) {
    selection.removeAllRanges();
    for (const range of ranges) selection.addRange(range);
  }
  return done;
}
