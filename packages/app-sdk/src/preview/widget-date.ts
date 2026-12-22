import type { WidgetResult } from "../widgets.js";

// Те же форматы, что в blocks.js платформы. Обе проверки читают примеры из contract/widget.json.
const DATE = /^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/;

function validDate(value: unknown): boolean {
  const day = typeof value === "string" && DATE.exec(value)?.[1];
  if (!day) return false;
  // Проверяем календарный день до перевода в UTC, иначе смещение может изменить дату.
  const at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day;
}

export function widgetDateError(result: unknown, path = "ответ"): string | undefined {
  const blocks = (result as WidgetResult | null)?.blocks;
  if (!Array.isArray(blocks)) return;
  for (const [i, block] of blocks.entries()) {
    if (block?.type === "row" || block?.type === "grid") {
      const problem = widgetDateError(block, `${path}.blocks[${i}]`);
      if (problem) return problem;
    }
    if (block?.type !== "steps" || !Array.isArray(block.items)) continue;
    for (const [j, item] of block.items.entries()) {
      if (item?.date !== undefined && !validDate(item.date)) {
        return `${path}.blocks[${i}].items[${j}].date: ожидается дата YYYY-MM-DD или дата со временем ISO 8601, например 2026-12-17T10:30:00.000Z`;
      }
    }
  }
}
