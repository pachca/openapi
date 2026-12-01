import type { OpenViewRequest } from "@pachca/app-sdk/pachca";

export const MAX_TEXT = 500;
export const AREAS = [
  { text: "Процессы", value: "process", selected: true },
  { text: "Офис", value: "office" },
];

export const ideaForm = (triggerId: string): OpenViewRequest => ({
  type: "modal",
  triggerId,
  callbackId: "idea",
  view: {
    title: "Новая идея",
    submitText: "Предложить",
    blocks: [
      { type: "input", name: "text", label: "Что предлагаете", multiline: true, required: true, maxLength: MAX_TEXT },
      { type: "select", name: "area", label: "О чём", required: true, options: AREAS },
    ],
  },
});
