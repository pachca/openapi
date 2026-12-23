import { day, definePreview, fail, pending, type PreviewData } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";

/** Ответ помощника, как его отдаёт `assistant.mine`. Имена и заявки придуманы: файл уходит с исходниками версии. */
interface Sample {
  _id: number;
  _creationTime: number;
  owner: string;
  day: string;
  question: string;
  text: string;
  tokens: number;
  attempts: number;
  maxSteps: number;
  maxTokens: number;
  end?: string;
  stop?: boolean;
  state?: string;
  code?: string;
  problem?: string; // видит только администратор
  drafts: Letter[];
}
interface Letter {
  _id: number;
  _creationTime: number;
  run: number;
  request: number;
  title: string;
  text: string;
  assignee: number;
  assigneeName: string;
  moved: boolean; // исполнителя сменили после того, как написан текст
  state: string;
}

let next = 100;
const run = (question: string, fields: Partial<Sample>): Sample => ({
  _id: ++next, _creationTime: Date.now(), owner: "1", day: day(0), question, text: "", tokens: 2400, attempts: 1, maxSteps: 6, maxTokens: 30_000, state: "success", drafts: [], ...fields,
});
const draft = (title: string, text: string, state: string, moved = false): Letter => ({
  _id: ++next, _creationTime: Date.now(), run: 1, request: 1, title, text, assignee: 31, assigneeName: "Константин Преображенский-Оболенский", moved, state,
});

const COOLER = "Новый кулер на третий этаж, в переговорную рядом с бухгалтерией";
const OPEN = `Открытых заявок две:

- **${COOLER}**, исполнитель ещё не ответил
- **Пропуск для гостя из Казани**

По первой подготовил сообщение исполнителю.`;

const answers: Sample[] = [
  run("Сколько заявок закрыли в декабре?", { end: "done", text: "В декабре закрыли четыре заявки. Последнюю, на монитор, вчера." }),
  run("Что с кулером? Если он застрял, спроси исполнителя.", {
    end: "done",
    text: OPEN,
    drafts: [draft(COOLER, "Добрый день! Когда привезут кулер в переговорную на третьем этаже?", "waiting")],
  }),
];

const one = (question: string, fields: Partial<Sample>): PreviewData<typeof api> => ({ assistant: { mine: [run(question, fields)] } });
const letters = (...states: string[]) => states.map((state) => draft(COOLER, "Добрый день! Когда привезут кулер?", state));

export default definePreview(api, {
  data: {
    assistant: {
      mine: () => answers,
      ask: ({ question }) => {
        if (answers.at(-1)?.state === "running") return fail("busy", "Помощник ещё отвечает на прошлый вопрос", 409);
        answers.push(run(question, { state: "running", tokens: 0 }));
        return next;
      },
      again: ({ id }) => {
        Object.assign(answers.find((a) => a._id === id)!, { state: "running", text: "", end: undefined, stop: undefined, drafts: [] });
      },
      stop: ({ id }) => {
        Object.assign(answers.find((a) => a._id === id)!, { state: "canceled", stop: true });
      },
      decide: ({ id, approved }) => {
        for (const d of answers.flatMap((a) => a.drafts)) if (d._id === id) d.state = approved ? "sent" : "declined";
      },
    },
  },
  shots: [
    { path: "/", name: "assistant" },
    { path: "/", name: "sent", click: ["Отправить исполнителю"] },
    { path: "/", name: "working", data: one("Какие заявки открыты?", { state: "running", text: "Открытых заявок две:\n\n- **Новый кулер**" }) },
    { path: "/", name: "queued", data: one("Какие заявки открыты?", { state: "pending" }) },
    { path: "/", name: "limit", data: one("Напиши по всем заявкам", { end: "limit", text: "Посмотрел открытые заявки, закрытые не успел.", drafts: letters("waiting", "waiting") }) },
    { path: "/", name: "failed", data: one("Какие заявки открыты?", { end: "failed", state: "failed", text: "Открытых заявок" }) },
    { path: "/", name: "problem", data: one("Какие заявки открыты?", { end: "done", text: "Прочитать заявки не получилось, попробуйте позже.", problem: "findRequests: TypeError: Cannot read properties of undefined (reading 'title')" }) },
    { path: "/", name: "interrupted", data: one("Какие заявки открыты?", { state: "failed", code: "interrupted" }) },
    { path: "/", name: "access", data: one("Какие заявки открыты?", { state: "failed", code: "access_changed", text: "Открытых заявок" }) },
    { path: "/", name: "moved", data: one("Спроси, когда привезут кулер", { end: "done", text: "Подготовил сообщение.", drafts: [draft(COOLER, "Добрый день! Когда привезут кулер?", "waiting", true)] }) },
    { path: "/", name: "decided", data: one("Спроси всех исполнителей", { end: "done", text: "Подготовил сообщения.", drafts: letters("sending", "sent", "declined", "failed", "unknown") }) },
    { path: "/", name: "empty", data: { assistant: { mine: [] } } },
    { path: "/", name: "loading", data: { assistant: { mine: pending } } },
  ],
});
