import type { BadgeProps } from "@pachca/app-react/ui";

/** Значки типов заявок и цвета статусов. */
export const ICONS: Record<string, string> = { vacation: "🌴", dayoff: "☀️", remote: "🏠" };

export const TONES: Record<string, BadgeProps["tone"]> = { new: "yellow", approved: "green", rejected: "red" };
