// Сколько тегов карточки сотрудника видно в одной строке.

/**
 * Сколько тегов из `widths` встаёт в строку шириной `width`, когда за ними нужен счётчик «+N» шириной `counter`, через `gap`.
 * Все влезают: все, без счётчика (место счётчика тогда не вычитается, иначе последний тег ушёл бы в «+1» зря). Иначе теги по
 * порядку, пока влезают, и ещё тот, что влезает хотя бы на треть (его обрежет многоточие). Первый тег виден всегда, пусть
 * обрезанный, а не один «+N» в узкой строке.
 */
export function fitTags(width: number, widths: readonly number[], counter: number, gap = 8): number {
  const n = widths.length;
  if (n === 0) return 0;
  if (widths.reduce((sum, w) => sum + w, 0) + gap * (n - 1) <= width) return n;
  const room = width - counter - gap;
  let count = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const w = widths[i]!;
    const next = total + (total === 0 ? w : w + gap);
    if (next < room) {
      total = next;
      count = i + 1;
      continue;
    }
    // Тег влезает хотя бы на треть: остаётся обрезанным (20 и gap: кружок тега виден целиком)
    const overflow = next - room;
    if (w - overflow + 20 + gap >= w / 3) count = i + 1;
    break;
  }
  return Math.max(1, count);
}
