import { describe, expect, test, vi } from "vitest";
import { artifactProblems, type BuiltApp, type BuiltFunction } from "../src/app.ts";
import { declaredCtx, type PachcaTransport } from "../src/client.ts";
import { bot } from "../src/rights.ts";

const employee = { kind: "job", docs: "Читает данные", pachca: { user: ["chats:read"] } };
const task = { kind: "job", docs: "Обрабатывает данные" };
const problems = (functions: Record<string, BuiltFunction>, rest: Partial<BuiltApp> = {}) =>
  artifactProblems({ db: true, functions, ...rest }, ["_scheduled"]);

describe("Исполнитель на всей цепочке", () => {
  const start = { docs: "Запуск", kind: "action", callers: { ui: true }, calls: ["m.plan"] };
  const planner = { kind: "mutation", docs: "Планирует", scheduler: { user: ["m.run"] } };
  const direct = { "m.start": start, "m.plan": planner, "m.run": employee };
  test("прямая цепочка может поставить задание сотрудника", () => {
    expect(problems(direct)).toEqual([]);
  });
  test("тот же помощник недоступен из фоновой работы, независимо от порядка обхода", () => {
    const background = { "m.batch": { ...task, calls: ["m.plan"] } };
    for (const graph of [{ ...direct, ...background }, { ...background, ...direct }]) {
      expect(problems(graph).join()).toContain("m.batch → m.plan: scheduler.user");
    }
  });
  test("смена исполнителя в середине продолжения и общий потомок", () => {
    const graph = {
      ...direct,
      "m.next": { ...task, scheduler: { continue: ["m.run", "m.next"] } },
      "m.batch": { ...task, scheduler: { bot: ["m.next"] } },
    };
    expect(problems(graph).join()).toContain("m.batch: scheduler.bot → m.next → m.run");
  });
  test("cron из кода проверяет обработчик, UTC и исполнителя", () => {
    const spec = { as: "bot" as const, handler: "m.run", name: "Подборка", args: {}, cron: "15 9 * * *" };
    expect(problems({ "m.run": task }, { crons: { daily: spec } })).toEqual([]);
    expect(problems(direct, { crons: { daily: spec } }).join()).toContain("crons.daily → m.run");
    expect(problems(direct, { crons: { daily: { ...spec, interval: 60000 } } }).join()).toContain("UTC");
  });
});

test("права подключения, права функции и имя переданного бота", () => {
  const quiz = bot({ name: "quiz", scopes: ["chats:read"] });
  const def = { ...task, pachca: { as: { quiz: ["chats:read"] } } };
  expect(problems({ "m.run": def }, { bots: { quiz } })).toEqual([]);
  expect(problems({ "m.run": def }, { bots: { quiz: { scopes: ["messages:create"] } } }).join()).toContain("pachca.as.quiz");
  const transport = {} as PachcaTransport;
  const as = vi.fn(() => transport);
  const ctx = declaredCtx("m.run", def, { pachca: { bot: transport, user: transport, as } });
  const pachca = ctx.pachca as { as(bot: { name: string }): unknown };
  pachca.as(quiz);
  expect(as).toHaveBeenCalledWith("quiz");
  expect(() => pachca.as({ name: "other" })).toThrow(/other/);
  expect(as).toHaveBeenCalledTimes(1);
});

test("планировщик передаёт проверенную ссылку и аргументы, calls не расширяет scheduler", () => {
  const create = vi.fn(() => "s-1");
  const next = vi.fn(() => ({ transition: true }));
  const def = { ...task, calls: ["m.plan"], scheduler: { bot: ["m.step"], continue: ["m.then"] } };
  const raw = { scheduler: { create, continue: next }, job: { scheduledAt: 1, startedAt: 7 } };
  const ctx = declaredCtx("m.run", def, raw);
  const scheduler = ctx.scheduler as Record<"create" | "continue", (input: unknown) => unknown>;
  let called = false;
  const handler = { get _name() { const n = called ? "m.other" : "m.step"; called = true; return n; } };
  const input = { name: "Загрузка", as: "bot", args: { page: 1 }, delay: 0 };
  expect(scheduler.create({ ...input, handler })).toBe("s-1");
  expect(create).toHaveBeenCalledWith({ ...input, handler: "m.step" });
  expect(() => scheduler.create({ ...input, handler: { _name: "m.plan" } })).toThrow(/scheduler.bot/);
  expect(() => scheduler.create({ ...input, as: "user", handler: { _name: "m.step" } })).toThrow(/scheduler.user/);
  expect(ctx.job).toEqual(raw.job);
  scheduler.continue({ handler: { _name: "m.then" }, args: { page: 2 } });
  expect(next).toHaveBeenCalledWith({ handler: "m.then", args: { page: 2 } });
});
