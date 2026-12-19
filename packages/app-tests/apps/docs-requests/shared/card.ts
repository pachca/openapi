import type { WidgetBlock } from "@pachca/app-sdk/server";
import { api } from "../_generated/api";
import { facts } from "./requests";

/** Что виджету нужно от ответа `requests.get`. */
interface Data {
  id: number;
  title: string;
  emoji: string;
  text?: string;
  startsOn?: string;
  endsOn?: string;
  sum?: number;
  status: string;
  authorName: string;
  steps: { userId: string; state: string; title?: string; comment?: string }[];
  canDecide: boolean;
}

const STEP = { queued: "waiting", waiting: "current", approved: "done", rejected: "rejected", skipped: "skipped" } as const;

const shownSteps = (r: Pick<Data, "steps">) => r.steps.filter((s) => s.state !== "replaced");

/**
 * Блоки заявки. Тот, чьего решения ждёт заявка, видит кнопки, остальные видят статус и ход согласования. Отказ требует
 * причины, поэтому «Отклонить» открывает заявку в приложении. Лежат отдельно от функции, чтобы те же блоки показал `preview.ts`.
 */
export function requestBlocks(r: Data): WidgetBlock[] {
  const head: WidgetBlock = { type: "heading", text: `${r.emoji} ${r.title}`, level: 3, description: [r.authorName, facts(r)].filter(Boolean).join(" · ") };
  if (r.canDecide) {
    return [
      head,
      ...(r.text ? [{ type: "text", text: r.text, lines: 2 } as const] : []),
      {
        type: "row",
        gap: 8,
        blocks: [
          { type: "button", text: "Согласовать", variant: "primary", size: "sm", action: { fn: api.approvals.decide, args: { request: r.id, approve: true } }, confirm: "Согласовать заявку?" },
          { type: "button", text: "Отклонить", variant: "secondary", size: "sm", path: `/inbox/${r.id}` },
        ],
      },
    ];
  }
  return [
    head,
    {
      type: "steps",
      ariaLabel: "Ход согласования",
      kind: "approval",
      items: shownSteps(r).map((s) => ({ title: s.title ?? "Согласующий", state: STEP[s.state as keyof typeof STEP] ?? "waiting", stateLabel: s.state === "waiting" ? "Решает" : undefined, userId: s.userId, note: s.comment })),
    },
  ];
}

/** Высота сообщения: у согласующего текст заявки и кнопки, после решения шаг на каждого согласующего. */
export function requestHeight(r: Pick<Data, "steps" | "text">, decide: boolean): number {
  if (decide) return r.text ? 162 : 112;
  return Math.min(84 + shownSteps(r).length * 50, 900);
}
