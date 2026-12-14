import assert from "node:assert/strict";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { BarChart } from "../src/ui/BarChart.tsx";
import { PieChart } from "../src/ui/PieChart.tsx";
import { LineChart } from "../src/ui/LineChart.tsx";
import { RadarChart } from "../src/ui/RadarChart.tsx";
import { RadialChart } from "../src/ui/RadialChart.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
let warns: ReturnType<typeof vi.spyOn>;
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  warns = vi.spyOn(console, "warn").mockImplementation(() => {});
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(async () => {
  await act(async () => root.unmount());
  // Предупреждения React (ключи, вложенность) приходят строкой, отказы обработчиков объектом ошибки
  expect(errors.mock.calls.filter(([first]) => typeof first === "string")).toEqual([]);
  el.remove();
  for (const left of document.querySelectorAll(".pui-chart-tip, .pui-host")) left.remove();
  vi.restoreAllMocks();
});

const NB = " ";
const show = (node: ReactNode) => act(async () => root.render(node));
const $ = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = el): E => {
  const found = scope.querySelector<E>(selector);
  assert.ok(found, selector);
  return found;
};
const all = (selector: string, scope: ParentNode = el) => [...scope.querySelectorAll<HTMLElement>(selector)];
const press = (target: Element, key: string) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const pointer = (target: Element, type: string, pointerType = "mouse") =>
  act(async () => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType })));
// React узнаёт об уходе указателя по pointerout с тем, куда он ушёл
const leave = (target: Element, pointerType = "mouse") =>
  act(async () => void target.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType, relatedTarget: document.body })));
const click = (target: HTMLElement) =>
  act(async () => {
    target.click();
  });
const cells = (scope: ParentNode = el) => all("table tbody tr", scope).map((row) => [...row.children].map((cell) => cell.textContent));
const tip = () => document.querySelector<HTMLElement>(".pui-chart-tip");
const live = () => $('[aria-live="polite"]').textContent;

type Day = { day: string; a: number | null; b: number };
const DAYS: Day[] = [
  { day: "2026-12-01", a: 3, b: 1 },
  { day: "2026-12-02", a: 5, b: 2 },
  { day: "2026-12-03", a: 2, b: 4 },
  { day: "2026-12-04", a: 4, b: 3 },
];
const two = [
  { label: "Открыто", value: (d: Day) => d.a },
  { label: "Закрыто", value: (d: Day) => d.b },
];

test("BarChart: tone красит столбцы по строке, и в подсказке, и лёжа; у нескольких рядов предупреждение", async () => {
  type Row = { name: string; delta: number };
  const rows: Row[] = [
    { name: "Продажи", delta: 12 },
    { name: "Склад", delta: -5 },
  ];
  const series = [{ label: "Изменение", value: (row: Row) => row.delta }];
  const tone = (row: Row) => (row.delta < 0 ? ("red" as const) : ("green" as const));
  await show(<BarChart ariaLabel="Изменение" data={rows} category={(row) => row.name} series={series} tone={tone} />);
  expect(all(".pui-bar-bar").map((bar) => bar.classList.contains("pui-chart-green") || bar.classList.contains("pui-chart-red"))).toEqual([true, true]);
  expect(all(".pui-bar-bar").map((bar) => bar.classList.contains("pui-chart-red"))).toEqual([false, true]);
  expect(all(".pui-bar-bar")[1]!.classList.contains("pui-bar-negative")).toBe(true);
  await press($(".pui-chart-plot"), "ArrowRight");
  await press($(".pui-chart-plot"), "ArrowRight");
  expect(tip()!.querySelector(".pui-chart-key")!.classList.contains("pui-chart-red")).toBe(true);
  await show(<BarChart ariaLabel="Изменение" data={rows} category={(row) => row.name} series={series} tone={tone} orientation="horizontal" />);
  expect(all(".pui-bar-hbar").map((bar) => bar.classList.contains("pui-chart-red"))).toEqual([false, true]);
  expect(warns).not.toHaveBeenCalled();
  await show(<BarChart ariaLabel="Заявки" data={DAYS} category={(d) => d.day} series={two} tone={() => "red"} />);
  expect(warns.mock.calls.flat().join(" ")).toContain("tone работает только с одним рядом");
  expect(all(".pui-bar-bar").some((bar) => bar.classList.contains("pui-chart-red"))).toBe(false);
});

test("LineChart: curve ступенями и плавно, точки на каждом значении", async () => {
  const draw = (extra: object) => show(<LineChart ariaLabel="Заявки" data={DAYS} category={(d) => d.day} series={two} {...extra} />);
  await draw({});
  const linear = $(".pui-line-path").getAttribute("d")!;
  expect(linear).toMatch(/^M[\d.]+,[\d.]+(L[\d.]+,[\d.]+){3}$/);
  await draw({ curve: "step" });
  const step = $(".pui-line-path").getAttribute("d")!;
  expect(step.match(/H/g)).toHaveLength(4);
  expect(step.match(/V/g)).toHaveLength(3);
  expect(step).not.toContain("L");
  await draw({ curve: "smooth" });
  const smooth = $(".pui-line-path").getAttribute("d")!;
  expect(smooth.match(/C/g)).toHaveLength(3);
  // Плавная линия между точками не выходит за их значения: наименьшее и наибольшее y не дальше самих точек
  const ys = [...smooth.matchAll(/C[\d.]+,([\d.]+) [\d.]+,([\d.]+) [\d.]+,([\d.]+)/g)].flatMap((found) => found.slice(1).map(Number));
  const points = [...linear.matchAll(/(?:M|L)[\d.]+,([\d.]+)/g)].map((found) => Number(found[1]));
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(Math.min(...points) - 0.2);
  expect(Math.max(...ys)).toBeLessThanOrEqual(Math.max(...points) + 0.2);
  // Точки: по умолчанию на конце ряда, с dots на каждом значении
  expect(all(".pui-line-dot")).toHaveLength(2);
  await draw({ dots: true });
  expect(all(".pui-line-dot")).toHaveLength(8);
  await draw({ curve: "step", area: true });
  expect($(".pui-line-fill").getAttribute("d")).toMatch(/^M[\d.]+,[\d.]+L.*H.*Z$/);
});

test("LineChart: stacked кладёт ряды друг на друга, в подсказке «Всего», заливка между рядами", async () => {
  await show(<LineChart ariaLabel="Заявки" data={DAYS} category={(d) => d.day} series={two} stacked />);
  expect(all(".pui-line-fill")).toHaveLength(2);
  expect($(".pui-line-stacked")).toBeTruthy();
  // Нижний ряд заливается до нуля, верхний до верха нижнего: путь возвращается назад
  expect(all(".pui-line-fill")[1]!.getAttribute("d")!.match(/L/g)!.length).toBeGreaterThanOrEqual(7);
  const plot = $(".pui-chart-plot");
  await press(plot, "ArrowRight");
  expect(live()).toBe("1 декабря 2026: Открыто 3, Закрыто 1, Всего 4");
  expect([...tip()!.querySelectorAll(".pui-chart-tip-row")].map((row) => row.textContent)).toContain("4Всего");
  expect(cells()[0]).toEqual(["1 декабря 2026", "3", "1", "4"]);
  // Верх второго ряда на уровне суммы: выше верха первого
  const tops = all(".pui-line-path").map((path) => Number(path.getAttribute("d")!.match(/^M[\d.]+,([\d.]+)/)![1]));
  expect(tops[1]!).toBeLessThan(tops[0]!);
  await show(<LineChart ariaLabel="Заявки" data={DAYS} category={(d) => d.day} series={[two[0]!]} stacked />);
  expect(all(".pui-line-fill")).toHaveLength(1);
  expect(el.querySelector(".pui-line-stacked")).toBeNull();
});

test("PieChart: сплошной круг, доли вместе 100%, без суммы в центре", async () => {
  const parts = [
    { name: "Продажи", sum: 600 },
    { name: "Склад", sum: 300 },
    { name: "Офис", sum: 100 },
  ];
  await show(<PieChart ariaLabel="Расходы" data={parts} category={(p) => p.name} value={(p) => p.sum} format="currency" />);
  expect($(".pui-donut-pie")).toBeTruthy();
  expect(all(".pui-donut-seg").map((seg) => seg.getAttribute("r"))).toEqual(["21", "21", "21"]);
  expect(all(".pui-donut-name").map((name) => name.textContent)).toEqual(["Продажи", "Склад", "Офис"]);
  expect(all(".pui-donut-share").map((share) => share.textContent)).toEqual(["60%", "30%", "10%"]);
  expect(all(".pui-donut-value")[0]!.textContent).toBe(`600${NB}₽`);
  expect(el.querySelector(".pui-donut-center b")).toBeNull();
  const body = $(".pui-donut-body");
  await press(body, "ArrowRight");
  expect(el.querySelector(".pui-donut-center b")).toBeNull();
  expect(all(".pui-donut-legend > li")[0]!.hasAttribute("data-active")).toBe(true);
  expect(live()).toBe(`Продажи: 600${NB}₽, 60%`);
  await show(<PieChart ariaLabel="Расходы" data={[]} category={(p: { name: string }) => p.name} value={() => 1} />);
  expect(el.querySelector(".pui-donut-pie")).toBeNull();
  expect($(".pui-donut-none").getAttribute("r")).toBe("42");
});

test("RadialChart: одно кольцо это прогресс, несколько с легендой и долями, полукруг", async () => {
  type Goal = { name: string; done: number };
  const goals: Goal[] = [
    { name: "Продажи", done: 72 },
    { name: "Отзывы", done: 40 },
    { name: "Сроки", done: 130 },
  ];
  const props = { ariaLabel: "Цели", category: (g: Goal) => g.name, value: (g: Goal) => g.done, format: "percent" as const };
  await show(<RadialChart {...props} data={[goals[0]!]} />);
  expect($(".pui-donut-center b").textContent).toBe("72%");
  expect($(".pui-donut-center span").textContent).toBe("Продажи");
  expect(el.querySelector(".pui-donut-legend")).toBeNull();
  expect(all(".pui-radial-ring")).toHaveLength(1);
  const track = Number($(".pui-radial-track").getAttribute("stroke-dasharray")!.split(" ")[0]);
  const arc = Number($(".pui-radial-arc").getAttribute("stroke-dasharray")!.split(" ")[0]);
  expect(arc / track).toBeCloseTo(0.72, 3);
  await show(<RadialChart {...props} data={goals} />);
  expect(all(".pui-radial-ring")).toHaveLength(3);
  expect(all(".pui-donut-name").map((name) => name.textContent)).toEqual(["Продажи", "Отзывы", "Сроки"]);
  // Больше целого не рисуется дальше круга, доля показывает как есть, но не больше 100%
  const full = all(".pui-radial-arc")[2]!.getAttribute("stroke-dasharray")!.split(" ");
  expect(Number(full[0])).toBeCloseTo(Number(all(".pui-radial-track")[2]!.getAttribute("stroke-dasharray")!.split(" ")[0]), 3);
  // Целое 100% и проценты: доля та же, что значение, второй раз её нет
  expect(all(".pui-donut-share").map((share) => share.textContent)).toEqual(["", "", ""]);
  expect(el.querySelector(".pui-donut-center b")).toBeNull();
  await press($(".pui-donut-body"), "ArrowRight");
  expect($(".pui-donut-center b").textContent).toBe("72%");
  expect($(".pui-donut-center span").textContent).toBe("Продажи");
  expect(live()).toBe("Продажи: 72%");
  expect(cells()[1]).toEqual(["Отзывы", "40%"]);
  await show(<RadialChart {...props} data={goals} format="number" max={200} />);
  expect(all(".pui-donut-share").map((share) => share.textContent)).toEqual(["36%", "20%", "65%"]);
  expect(cells()[0]).toEqual(["Продажи", "72", "36%"]);
  await show(<RadialChart {...props} data={[goals[0]!]} shape="half" max={200} />);
  expect($(".pui-radial-half")).toBeTruthy();
  expect($("svg").getAttribute("viewBox")).toBe("0 0 100 52");
  const half = Number($(".pui-radial-track").getAttribute("stroke-dasharray")!.split(" ")[0]);
  const ring = Number($(".pui-radial-track").getAttribute("stroke-dasharray")!.split(" ")[1]);
  expect(half / ring).toBeCloseTo(0.5, 3);
  expect(Number($(".pui-radial-arc").getAttribute("stroke-dasharray")!.split(" ")[0]) / half).toBeCloseTo(0.36, 3);
  await show(<RadialChart {...props} data={undefined} />);
  expect($(".pui-donut-wait")).toBeTruthy();
  await show(<RadialChart {...props} data={[]} />);
  expect($(".pui-donut-empty").textContent).toBe("Нет данных");
});

test("RadialChart: шесть колец не рисуются, предупреждение", async () => {
  const many = Array.from({ length: 6 }, (_, index) => ({ name: `Цель ${index}`, done: 10 * (index + 1) }));
  await show(<RadialChart ariaLabel="Цели" data={many} category={(g) => g.name} value={(g) => g.done} />);
  expect(all(".pui-radial-ring")).toHaveLength(5);
  expect(warns.mock.calls.flat().join(" ")).toContain("больше 5 колец");
});

test("RadarChart: в узкой карточке боковые подписи получают место целиком, многоугольник меньше", async () => {
  type Skill = { name: string; value: number };
  const skills: Skill[] = [
    { name: "Скорость", value: 80 },
    { name: "Поддержка", value: 60 },
    { name: "Цена", value: 40 },
    { name: "Качество", value: 70 },
  ];
  const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")!;
  const sides = () => all(".pui-radar-label").filter((label) => label.dataset.side !== "middle").map((label) => label.style.maxWidth);
  try {
    // Карточка в сайдбаре 350: на график 266 px
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 266 });
    await show(<RadarChart ariaLabel="Оценки" data={skills} category={(s) => s.name} series={[{ label: "Оценка", value: (s: Skill) => s.value }]} />);
    expect(sides()).toEqual(["71px", "71px"]);
    // Широкая карточка как раньше: 84 на подпись
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 600 });
    await show(<RadarChart key="wide" ariaLabel="Оценки" data={skills} category={(s) => s.name} series={[{ label: "Оценка", value: (s: Skill) => s.value }]} />);
    expect(sides()).toEqual(["76px", "76px"]);
  } finally {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", width);
  }
});

test("RadarChart: оси, многоугольники рядов, подписи, таблица, выбор оси стрелками", async () => {
  type Skill = { name: string; now: number; goal: number | null };
  const skills: Skill[] = [
    { name: "Продажи", now: 80, goal: 90 },
    { name: "Сервис", now: 60, goal: null },
    { name: "Логистика", now: 40, goal: 70 },
    { name: "Финансы", now: 70, goal: 85 },
  ];
  const series = [
    { label: "Сейчас", value: (s: Skill) => s.now },
    { label: "Цель", value: (s: Skill) => s.goal },
  ];
  await show(<RadarChart ariaLabel="Навыки" data={skills} category={(s) => s.name} series={series} />);
  expect(all(".pui-radar-axis")).toHaveLength(4);
  expect(all(".pui-radar-shape")).toHaveLength(2);
  expect(all(".pui-radar-filled")).toHaveLength(2);
  expect(all(".pui-radar-ring").length).toBeGreaterThanOrEqual(2);
  expect(all(".pui-radar-label").map((label) => label.textContent)).toEqual(["Продажи", "Сервис", "Логистика", "Финансы"]);
  // Пропуск не рисует точку, остальные на месте
  expect(all(".pui-radar-dot")).toHaveLength(7);
  expect(all(".pui-chart-legend .pui-chart-key")).toHaveLength(2);
  expect(cells()[1]).toEqual(["Сервис", "60", "—"]);
  const plot = $(".pui-radar-plot");
  await press(plot, "ArrowRight");
  await press(plot, "ArrowRight");
  expect(live()).toBe("Сервис: Сейчас 60, Цель —");
  expect(all(".pui-radar-label")[1]!.hasAttribute("data-active")).toBe(true);
  expect(tip()!.textContent).toContain("Сервис");
  await press(plot, "Escape");
  expect(tip()).toBeNull();
  await show(<RadarChart ariaLabel="Навыки" data={skills} category={(s) => s.name} series={[series[0]!]} area={false} />);
  expect(all(".pui-radar-filled")).toHaveLength(0);
  expect(el.querySelector(".pui-chart-legend")).toBeNull();
  await show(<RadarChart ariaLabel="Навыки" data={undefined} category={(s: Skill) => s.name} series={series} />);
  expect($(".pui-radar-wait")).toBeTruthy();
  await show(<RadarChart ariaLabel="Навыки" data={[]} category={(s: Skill) => s.name} series={series} />);
  expect($(".pui-chart-empty").textContent).toBe("Нет данных");
  await show(<RadarChart ariaLabel="Навыки" data={skills.slice(0, 2)} category={(s) => s.name} series={series} />);
  expect(warns.mock.calls.flat().join(" ")).toContain("осей меньше трёх");
});

test("новые графики принимают класс, стиль, id и ref", async () => {
  const rows = [{ n: "а", v: 1 }, { n: "б", v: 2 }, { n: "в", v: 3 }];
  const refs: (HTMLElement | null)[] = [];
  const keep = (node: HTMLElement | null) => void refs.push(node);
  await show(
    <>
      <PieChart ariaLabel="Круг" data={rows} category={(r) => r.n} value={(r) => r.v} id="pie" className="mine" ref={keep} />
      <RadialChart ariaLabel="Кольца" data={rows} category={(r) => r.n} value={(r) => r.v} id="radial" className="mine" ref={keep} />
      <RadarChart ariaLabel="Радар" data={rows} category={(r) => r.n} series={[{ label: "Ряд", value: (r) => r.v }]} id="radar" className="mine" style={{ margin: 1 }} ref={keep} />
    </>
  );
  expect(all("figure.mine").map((figure) => figure.id)).toEqual(["pie", "radial", "radar"]);
  expect(refs.filter(Boolean)).toHaveLength(3);
});
