import type { WidgetBlock } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { daysIn } from "./dates";
import { kindOf } from "./kinds";
import { daysName, periodName } from "./text";

/** Что виджету нужно от ответа `vacations.get`. */
interface Data {
  _id: number;
  from: string;
  to: string;
  kind?: string;
  comment?: string;
  state?: string;
  ownerName: string;
  canDecide: boolean;
  canSetStatus: boolean;
}

const STATES = {
  pending: { type: "badge", text: "Ждёт согласования", tone: "yellow", icon: "clock" },
  rejected: { type: "badge", text: "Отклонён", tone: "red" },
  approved: { type: "badge", text: "Согласован", tone: "green", icon: "check" },
} as const;

/**
 * Отпуск в сообщении согласующему. Пока решения ждут от него, под отпуском кнопки, потом статус. Отказ просит причину,
 * поэтому «Отклонить» открывает отпуск в приложении. Сотруднику, чей отпуск согласовали уже на ходу, кнопка ставит статус. Блоки лежат отдельно от функции, чтобы их же показал `preview.ts`.
 */
export function vacationBlocks(x: Data | null): WidgetBlock[] {
  if (!x) return [{ type: "heading", text: "Запись удалена", level: 3, description: "Сотрудник убрал её из календаря" }];
  const kind = kindOf(x.kind);
  return [
    { type: "heading", text: `${kind.status.emoji} ${kind.name}, ${periodName(x.from, x.to)}`, level: 3, description: `${x.ownerName} · ${daysName(daysIn(x.from, x.to))}` },
    { type: "text", text: x.comment || "Без комментария", tone: "muted", size: "sm" },
    x.canDecide
      ? {
          type: "row",
          gap: 8,
          blocks: [
            { type: "button", text: "Согласовать", variant: "primary", size: "sm", action: { fn: api.approval.decide, args: { id: x._id, approve: true } }, confirm: "Согласовать отпуск?" },
            { type: "button", text: "Отклонить", variant: "secondary", size: "sm", path: `/vacations/${x._id}` },
          ],
        }
      : x.canSetStatus
        ? { type: "row", gap: 8, blocks: [{ type: "button", text: "Поставить статус", variant: "primary", size: "sm", action: { fn: api.statuses.now, args: { id: x._id } } }] }
        : STATES[x.state === "pending" || x.state === "rejected" ? x.state : "approved"],
  ];
}

/** Высота сообщения: строк у виджета всегда три, поэтому после решения она та же. */
export const VACATION_HEIGHT = 140;
