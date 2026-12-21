import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { BarChart } from "../src/ui/BarChart.tsx";
import { DonutChart } from "../src/ui/DonutChart.tsx";
import { Heatmap } from "../src/ui/Heatmap.tsx";
import { LineChart } from "../src/ui/LineChart.tsx";
import { Sparkline } from "../src/ui/Sparkline.tsx";
import { Stat } from "../src/ui/Stat.tsx";
import { errorText } from "../src/ui/errorText.ts";
import { axisText, formatTick, formatValue, fullText, scaleOf, sharesOf, thinLabels } from "../src/ui/internal/chart.ts";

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

type Month = { month: string; income: number; spend: number | null };
const MONTHS: Month[] = [
  { month: "2026-10", income: 12500, spend: 4990 },
  { month: "2026-11", income: 18000, spend: null },
  { month: "2026-12", income: 9000, spend: 7000 },
];
const money = [
  { label: "Выручка", value: (m: Month) => m.income },
  { label: "Расходы", value: (m: Month) => m.spend },
];

test("числа: разряды неразрывным пробелом, рубли, проценты без пробела, прочерк", () => {
  expect(formatValue(12500)).toBe(`12${NB}500`);
  expect(formatValue(4990, "currency")).toBe(`4${NB}990${NB}₽`);
  expect(formatValue(1234.5)).toBe(`1${NB}234,5`);
  expect(formatValue(42, "percent")).toBe("42%");
  expect(formatValue(7.25, "percent")).toBe("7,3%");
  expect(formatValue(null)).toBe("—");
  expect(formatValue(undefined)).toBe("—");
  expect(formatValue(Number.NaN)).toBe("—");
  expect(formatValue(-0)).toBe("0");
  expect(formatValue(5, (value) => `${value} шт.`)).toBe("5 шт.");
  expect(formatTick(10000, "number", true)).toBe(`10${NB}тыс.`);
  expect(formatTick(1200000, "number", true)).toBe(`1,2${NB}млн`);
  expect(formatTick(10000, "currency", true)).toBe(`10${NB}тыс.${NB}₽`);
  expect(formatTick(400, "number", false)).toBe("400");
});

test("деления: круглый шаг, ноль на оси, от трёх до шести, у счётных величин без дробей", () => {
  expect(scaleOf([412, 380, 642]).ticks).toEqual([0, 200, 400, 600, 800]);
  expect(scaleOf([12.5, -11.3]).ticks).toEqual([-20, -10, 0, 10, 20]);
  expect(scaleOf([1]).ticks).toEqual([0, 1, 2]);
  expect(scaleOf([2]).ticks).toEqual([0, 1, 2]);
  expect(scaleOf([0.3, 0.7]).ticks).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  expect(scaleOf([0, 0]).hidden).toBe(true);
  expect(scaleOf([]).hidden).toBe(true);
  for (const values of [[1], [3], [7], [99], [101], [12345], [0.01], [-5, 5], [-1], [250, -3]]) {
    const { ticks } = scaleOf(values);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks).toContain(0);
    expect(ticks[0]).toBeLessThanOrEqual(Math.min(0, ...values));
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(Math.max(0, ...values));
  }
  expect(scaleOf([10000]).compact).toBe(true);
  expect(scaleOf([7000]).compact).toBe(false);
});

test("подписи дат: «2 дек» под осью, «2 декабря 2026» в подсказке, месяц и остальное", () => {
  expect(axisText("2026-12-02")).toBe("2 дек");
  expect(fullText("2026-12-02")).toBe("2 декабря 2026");
  expect(axisText("2026-05-09")).toBe("9 мая");
  expect(axisText("2026-05")).toBe("май");
  expect(fullText("2026-05")).toBe("Май 2026");
  expect(axisText("Отдел продаж")).toBe("Отдел продаж");
  expect(axisText("2026-02-31")).toBe("2026-02-31");
});

test("доли: вместе ровно 100", () => {
  const shares = sharesOf([1, 1, 1]);
  expect(shares).toEqual([33.4, 33.3, 33.3]);
  expect(sharesOf([1840, 420, 186.5, 310, 64, 98, 12.4]).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  expect(sharesOf([0, 0])).toEqual([0, 0]);
});

test("подписи оси прореживаются по ширине: в узком меньше, первая и последняя на месте", () => {
  const texts = Array.from({ length: 30 }, (_, i) => `${i + 1} ноя`);
  const at = (width: number) => thinLabels(texts, texts.map((_, i) => (i / 29) * width), width);
  const narrow = at(280);
  const wide = at(1000);
  expect(narrow.size).toBeLessThan(wide.size);
  expect(narrow.size).toBeGreaterThanOrEqual(3);
  for (const shown of [narrow, wide]) {
    expect(shown.get(0)).toBe("start");
    expect(shown.get(29)).toBe("end");
  }
  expect(thinLabels(["янв", "фев", "мар"], [100, 300, 500], 600).size).toBe(3);
  expect(thinLabels([], [], 600).size).toBe(0);
});

test("BarChart: подпись для диктора, таблица со значениями, легенда для двух рядов", async () => {
  await show(<BarChart ariaLabel="Выручка по месяцам" data={MONTHS} category={(m) => m.month} series={money} format="currency" />);
  const figure = $("figure");
  expect(figure.getAttribute("aria-label")).toBe("Выручка по месяцам");
  const plot = $(".pui-chart-plot");
  expect(plot.getAttribute("role")).toBe("group");
  expect(plot.getAttribute("aria-roledescription")).toBe("график");
  expect(plot.getAttribute("tabindex")).toBe("0");
  expect($("caption").textContent).toBe("Выручка по месяцам");
  expect(all("thead th").map((th) => th.textContent)).toEqual(["Выручка", "Расходы"]);
  expect(cells()).toEqual([
    ["Октябрь 2026", `12${NB}500${NB}₽`, `4${NB}990${NB}₽`],
    ["Ноябрь 2026", `18${NB}000${NB}₽`, "—"],
    ["Декабрь 2026", `9${NB}000${NB}₽`, `7${NB}000${NB}₽`],
  ]);
  expect(all(".pui-chart-legend li").map((li) => li.textContent)).toEqual(["Выручка", "Расходы"]);
  expect(all(".pui-chart-ytick").map((tick) => tick.textContent)).toEqual([`0${NB}₽`, `5${NB}тыс.${NB}₽`, `10${NB}тыс.${NB}₽`, `15${NB}тыс.${NB}₽`, `20${NB}тыс.${NB}₽`]);
  expect(all(".pui-chart-xtick").map((tick) => tick.textContent)).toEqual(["окт", "ноя", "дек"]);
  expect(all(".pui-bar-band")).toHaveLength(3);
  // Пропуск не рисует столбец, но место ряда остаётся
  expect(all(".pui-bar-band")[1]!.querySelectorAll(".pui-bar-bar")).toHaveLength(1);
  expect(all(".pui-bar-band")[1]!.querySelectorAll(".pui-bar-slot")).toHaveLength(2);
  expect(all(".pui-chart-y [aria-hidden], .pui-chart-x").length + all('[aria-hidden="true"]').length).toBeGreaterThan(0);
});

test("BarChart: один ряд без легенды, высота задаётся, подписи над столбцами только по просьбе", async () => {
  const data = [
    { day: "2026-12-01", count: 12 },
    { day: "2026-12-02", count: -3 },
  ];
  await show(<BarChart ariaLabel="Заявки" data={data} category={(d) => d.day} series={[{ label: "Заявки", value: (d) => d.count }]} height={180} />);
  expect(el.querySelector(".pui-chart-legend")).toBeNull();
  expect($<HTMLElement>("figure").style.getPropertyValue("--pui-chart-height")).toBe("180px");
  expect(el.querySelector(".pui-bar-cap")).toBeNull();
  expect(all(".pui-bar-bar")[1]!.classList.contains("pui-bar-negative")).toBe(true);
  expect(cells()).toEqual([
    ["1 декабря 2026", "12"],
    ["2 декабря 2026", "-3"],
  ]);
  await show(<BarChart ariaLabel="Заявки" data={data} category={(d) => d.day} showValues series={[{ label: "Заявки", value: (d) => d.count }]} />);
  expect(all(".pui-bar-cap").map((cap) => cap.textContent)).toEqual(["12", "-3"]);
  await show(<BarChart ariaLabel="Заявки" data={MONTHS} category={(m) => m.month} showValues series={money} />);
  expect(el.querySelector(".pui-bar-cap")).toBeNull();
});

test("BarChart: цвета рядов по порядку, седьмой серый с предупреждением, свой цвет сильнее", async () => {
  const series = Array.from({ length: 7 }, (_, i) => ({ label: `Ряд ${i + 1}`, value: () => i + 1 }));
  await show(<BarChart ariaLabel="Ряды" data={[{}]} category={() => "Итог"} series={series} />);
  const tones = all(".pui-chart-legend .pui-chart-key").map((key) => [...key.classList].find((name) => /^pui-chart-(?!key)/.test(name)));
  expect(tones).toEqual(["pui-chart-blue", "pui-chart-green", "pui-chart-yellow", "pui-chart-purple", "pui-chart-red", "pui-chart-cyan", "pui-chart-gray"]);
  expect(warns.mock.calls.join(" ")).toContain("больше 6 рядов");
  await show(<BarChart ariaLabel="Ряды" data={[{}]} category={() => "Итог"} series={[{ label: "А", value: () => 1, tone: "red" }, { label: "Б", value: () => 2 }]} />);
  expect(all(".pui-chart-legend .pui-chart-key").map((key) => key.className)).toEqual([
    "pui-chart-key pui-chart-key-bar pui-chart-red",
    "pui-chart-key pui-chart-key-bar pui-chart-green",
  ]);
});

test("BarChart: пока данных нет, заготовка, пустые данные и одни пропуски показывают «Нет данных»", async () => {
  await show(<BarChart ariaLabel="Заявки" data={undefined as Month[] | undefined} category={(m) => m.month} series={money} />);
  expect($("figure").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-chart-wait-bar")).toHaveLength(5);
  expect(el.textContent).toContain("Загрузка");
  expect(el.querySelector("table")).toBeNull();
  expect($(".pui-chart-plot").hasAttribute("tabindex")).toBe(false);
  await show(<BarChart ariaLabel="Заявки" data={[] as Month[]} category={(m) => m.month} series={money} />);
  expect($(".pui-chart-empty").textContent).toBe("Нет данных");
  expect(el.querySelector(".pui-chart-legend")).toBeNull();
  expect($("figure").hasAttribute("aria-busy")).toBe(false);
  await show(<BarChart ariaLabel="Заявки" data={[{ month: "2026-12", income: Number.NaN, spend: null }]} category={(m) => m.month} series={money} empty="Заявок не было" />);
  expect($(".pui-chart-empty").textContent).toBe("Заявок не было");
  await show(<BarChart ariaLabel="Заявки" orientation="horizontal" data={undefined as Month[] | undefined} category={(m) => m.month} series={money} />);
  expect(all(".pui-bar-wait")).toHaveLength(5);
  await show(<BarChart ariaLabel="Заявки" orientation="horizontal" data={[] as Month[]} category={(m) => m.month} series={money} />);
  expect($(".pui-chart-empty").textContent).toBe("Нет данных");
});

test("BarChart: стрелки выбирают столбец, подсказка и строка для диктора, Escape и прокрутка прячут", async () => {
  await show(<BarChart ariaLabel="Выручка" data={MONTHS} category={(m) => m.month} series={money} format="currency" />);
  const plot = $(".pui-chart-plot");
  await press(plot, "ArrowRight");
  expect(all(".pui-bar-band")[0]!.hasAttribute("data-active")).toBe(true);
  await press(plot, "ArrowRight");
  expect(all(".pui-bar-band")[1]!.hasAttribute("data-active")).toBe(true);
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Ноябрь 2026");
  expect([...tip()!.querySelectorAll(".pui-chart-tip-row")].map((row) => row.textContent)).toEqual([`18${NB}000${NB}₽Выручка`, "—Расходы"]);
  expect(live()).toBe(`Ноябрь 2026: Выручка 18${NB}000${NB}₽, Расходы —`);
  await press(plot, "End");
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Декабрь 2026");
  await press(plot, "ArrowRight");
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Декабрь 2026");
  await press(plot, "Home");
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Октябрь 2026");
  await press(plot, "Escape");
  expect(tip()).toBeNull();
  expect(live()).toBe("");
  await press(plot, "ArrowLeft");
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Декабрь 2026");
  await act(async () => void window.dispatchEvent(new Event("scroll")));
  expect(tip()).toBeNull();
  // Стрелки вверх и вниз у стоячих столбцов не перехватываются: ими прокручивают страницу
  const down = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
  await act(async () => void plot.dispatchEvent(down));
  expect(down.defaultPrevented).toBe(false);
});

test("BarChart: мышь над столбцом показывает подсказку без строки для диктора, уход прячет, касание оставляет", async () => {
  await show(<BarChart ariaLabel="Выручка" data={MONTHS} category={(m) => m.month} series={money} />);
  await pointer(all(".pui-bar-band")[2]!, "pointermove");
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Декабрь 2026");
  expect(live()).toBe("");
  expect(el.querySelector(".pui-bar-hover")).not.toBeNull();
  await leave(all(".pui-bar-band")[2]!);
  expect(tip()).toBeNull();
  await pointer(all(".pui-bar-band")[0]!, "pointerdown", "touch");
  await leave(all(".pui-bar-band")[0]!, "touch");
  expect(tip()!.querySelector(".pui-chart-tip-title")!.textContent).toBe("Октябрь 2026");
});

test("BarChart: стопкой, в подсказке каждый ряд и «Всего», зазор у частей кроме нижней", async () => {
  await show(<BarChart ariaLabel="Заявки" data={MONTHS} category={(m) => m.month} series={money} stacked />);
  expect(all("thead th").map((th) => th.textContent)).toEqual(["Выручка", "Расходы", "Всего"]);
  expect(cells()[0]).toEqual(["Октябрь 2026", `12${NB}500`, `4${NB}990`, `17${NB}490`]);
  const band = all(".pui-bar-band")[0]!;
  expect(band.querySelectorAll(".pui-bar-stack")).toHaveLength(1);
  const segments = [...band.querySelectorAll(".pui-bar-seg")];
  expect(segments.map((seg) => seg.classList.contains("pui-bar-gap"))).toEqual([false, true]);
  expect(segments.map((seg) => seg.classList.contains("pui-bar-end"))).toEqual([false, true]);
  await press($(".pui-chart-plot"), "ArrowRight");
  const rows = [...tip()!.querySelectorAll(".pui-chart-tip-row")];
  expect(rows.map((row) => row.textContent)).toEqual([`12${NB}500Выручка`, `4${NB}990Расходы`, `17${NB}490Всего`]);
  expect(rows[2]!.classList.contains("pui-chart-tip-total")).toBe(true);
  expect(live()).toBe(`Октябрь 2026: Выручка 12${NB}500, Расходы 4${NB}990, Всего 17${NB}490`);
});

test("BarChart: Enter и нажатие на столбец отдают строку данных, отказ становится уведомлением", async () => {
  const onClick = vi.fn((row: Month) => (row.month === "2026-12" ? Promise.reject(new Error("Нет доступа к отчёту")) : undefined));
  await show(<BarChart ariaLabel="Выручка" data={MONTHS} category={(m) => m.month} series={money} onClick={onClick} />);
  expect($("figure").classList.contains("pui-chart-clickable")).toBe(true);
  const plot = $(".pui-chart-plot");
  await press(plot, "Enter");
  expect(onClick).not.toHaveBeenCalled();
  await press(plot, "ArrowRight");
  await press(plot, "Enter");
  expect(onClick).toHaveBeenLastCalledWith(MONTHS[0]);
  await click(all(".pui-bar-band")[1]!);
  expect(onClick).toHaveBeenLastCalledWith(MONTHS[1]);
  await click(all(".pui-bar-band")[2]!);
  await act(async () => new Promise((done) => setTimeout(done, 0)));
  expect(onClick).toHaveBeenLastCalledWith(MONTHS[2]);
  expect([...document.querySelectorAll(".pui-toast")].map((toast) => toast.textContent).join(" ")).toContain(errorText(new Error("Нет доступа к отчёту")));
});

test("BarChart лёжа: подпись, столбец и число, стрелки вверх и вниз, отрицательные от нуля", async () => {
  const data = [
    { team: "Служба поддержки клиентов", change: 12.5 },
    { team: "Закупки", change: -4.2 },
  ];
  await show(<BarChart ariaLabel="Изменение" orientation="horizontal" data={data} category={(d) => d.team} format="percent" series={[{ label: "Изменение", value: (d) => d.change }]} />);
  expect($("figure").classList.contains("pui-bar-solo")).toBe(true);
  expect(all(".pui-bar-text").map((text) => text.getAttribute("title"))).toEqual(["Служба поддержки клиентов", "Закупки"]);
  expect(all(".pui-bar-value").map((value) => value.textContent)).toEqual(["12,5%", "-4,2%"]);
  // В узком месте число встаёт в строку подписи
  expect(all(".pui-bar-head").map((value) => value.textContent)).toEqual(["12,5%", "-4,2%"]);
  expect(el.querySelector(".pui-bar-zero")).not.toBeNull();
  expect(all(".pui-bar-hbar")[1]!.classList.contains("pui-bar-negative")).toBe(true);
  expect($<HTMLElement>("figure").style.getPropertyValue("--pui-bar-left")).not.toBe("0px");
  const plot = $(".pui-chart-plot");
  await press(plot, "ArrowDown");
  await press(plot, "ArrowDown");
  expect(all(".pui-bar-row")[1]!.hasAttribute("data-active")).toBe(true);
  expect(live()).toBe("Закупки: Изменение -4,2%");
  await press(plot, "ArrowUp");
  expect(all(".pui-bar-row")[0]!.hasAttribute("data-active")).toBe(true);
  const right = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
  await act(async () => void plot.dispatchEvent(right));
  expect(right.defaultPrevented).toBe(false);
});

test("BarChart лёжа: несколько рядов по строке на ряд с числом у каждого, стопкой одно число суммы", async () => {
  await show(<BarChart ariaLabel="План и факт" orientation="horizontal" data={MONTHS} category={(m) => m.month} series={money} />);
  expect($("figure").classList.contains("pui-bar-solo")).toBe(false);
  expect(all(".pui-bar-row")[0]!.querySelectorAll(".pui-bar-line")).toHaveLength(2);
  expect(el.querySelector(".pui-bar-head")).toBeNull();
  expect(all(".pui-bar-value").map((value) => value.textContent)).toEqual([`12${NB}500`, `4${NB}990`, `18${NB}000`, `9${NB}000`, `7${NB}000`]);
  await show(<BarChart ariaLabel="Стопкой" orientation="horizontal" stacked data={MONTHS} category={(m) => m.month} series={money} />);
  expect(all(".pui-bar-row")[0]!.querySelectorAll(".pui-bar-line")).toHaveLength(1);
  expect(all(".pui-bar-value").map((value) => value.textContent)).toEqual([`17${NB}490`, `18${NB}000`, `16${NB}000`]);
  expect(all(".pui-bar-head").map((value) => value.textContent)).toEqual([`17${NB}490`, `18${NB}000`, `16${NB}000`]);
});

test("BarChart: сто столбцов в узком месте рисуются, подписей под осью меньше", async () => {
  const data = Array.from({ length: 100 }, (_, i) => ({ name: `Неделя ${i + 1}`, value: i }));
  await show(<BarChart ariaLabel="Недели" data={data} category={(d) => d.name} series={[{ label: "Заявки", value: (d) => d.value }]} />);
  expect(all(".pui-bar-band")).toHaveLength(100);
  expect($(".pui-bar-bands").classList.contains("pui-bar-dense")).toBe(true);
  const ticks = all(".pui-chart-xtick").map((tick) => tick.textContent);
  expect(ticks.length).toBeLessThan(15);
  expect(ticks[0]).toBe("Неделя 1");
  expect(ticks[ticks.length - 1]).toBe("Неделя 100");
  expect(cells()).toHaveLength(100);
});

test("LineChart: пропуск рвёт линию, точка на конце каждого ряда, заливка по просьбе", async () => {
  type Day = { day: string; a: number | null; b: number };
  const data: Day[] = [
    { day: "2026-12-01", a: 3, b: 1 },
    { day: "2026-12-02", a: 5, b: 2 },
    { day: "2026-12-03", a: null, b: 4 },
    { day: "2026-12-04", a: 4, b: 3 },
    { day: "2026-12-05", a: 6, b: 5 },
  ];
  const series = [
    { label: "Открыто", value: (d: Day) => d.a },
    { label: "Закрыто", value: (d: Day) => d.b },
  ];
  await show(<LineChart ariaLabel="Заявки" data={data} category={(d) => d.day} series={series} />);
  const paths = all(".pui-line-path");
  expect(paths).toHaveLength(2);
  expect(paths[0]!.getAttribute("d")!.match(/M/g)).toHaveLength(2);
  expect(paths[1]!.getAttribute("d")!.match(/M/g)).toHaveLength(1);
  expect(el.querySelector(".pui-line-fill")).toBeNull();
  expect(all(".pui-line-dot")).toHaveLength(2);
  expect(all(".pui-chart-legend .pui-chart-key-line")).toHaveLength(2);
  expect(all(".pui-chart-xtick")[0]!.textContent).toBe("1 дек");
  expect(cells()[2]).toEqual(["3 декабря 2026", "—", "4"]);
  await show(<LineChart ariaLabel="Заявки" data={data} category={(d) => d.day} series={series} area />);
  expect(all(".pui-line-fill")).toHaveLength(2);
  expect(all(".pui-line-fill")[0]!.getAttribute("d")!.match(/Z/g)).toHaveLength(2);
  const plot = $(".pui-chart-plot");
  await press(plot, "ArrowRight");
  await press(plot, "ArrowRight");
  await press(plot, "ArrowRight");
  expect(el.querySelector(".pui-line-cross")).not.toBeNull();
  expect(all(".pui-line-hover")).toHaveLength(1);
  expect(live()).toBe("3 декабря 2026: Открыто —, Закрыто 4");
  expect([...tip()!.querySelectorAll(".pui-chart-tip-row .pui-chart-key-line")]).toHaveLength(2);
});

test("LineChart: год по дням, одна точка, заготовка и пусто", async () => {
  const year = Array.from({ length: 365 }, (_, i) => ({ day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), v: i % 50 }));
  await show(<LineChart ariaLabel="Год" data={year} category={(d) => d.day} series={[{ label: "Сотрудники", value: (d) => d.v }]} />);
  const ticks = all(".pui-chart-xtick").map((tick) => tick.textContent);
  expect(ticks.length).toBeLessThan(15);
  expect(ticks[0]).toBe("1 янв");
  expect(ticks[ticks.length - 1]).toBe("31 дек");
  expect(cells()).toHaveLength(365);
  expect(all(".pui-line-dot")).toHaveLength(1);
  await show(<LineChart ariaLabel="Одна" data={[{ day: "2026-12-02", v: 3 }]} category={(d) => d.day} series={[{ label: "Сотрудники", value: (d) => d.v }]} />);
  expect(all(".pui-line-dot")).toHaveLength(1);
  expect($<HTMLElement>(".pui-line-dot").style.left).toBe("50%");
  await show(<LineChart ariaLabel="Год" data={undefined as { day: string; v: number }[] | undefined} category={(d) => d.day} series={[{ label: "Сотрудники", value: (d) => d.v }]} />);
  expect(all(".pui-chart-wait-bar")).toHaveLength(5);
  await show(<LineChart ariaLabel="Год" data={[]} category={(d: { day: string }) => d.day} series={[{ label: "Сотрудники", value: () => 1 }]} />);
  expect($(".pui-chart-empty").textContent).toBe("Нет данных");
});

type Part = { name: string; sum: number };
const PARTS: Part[] = [
  { name: "Зарплаты", sum: 1840000 },
  { name: "Аренда офиса", sum: 420000 },
  { name: "Сервисы", sum: 186500 },
  { name: "Реклама", sum: 310000 },
  { name: "Обучение", sum: 64000 },
  { name: "Командировки", sum: 98000 },
  { name: "Канцелярия", sum: 12400 },
];

test("DonutChart: больше шести частей складываются в «Другое», доли вместе 100%, сумма в центре", async () => {
  await show(<DonutChart ariaLabel="Расходы" data={PARTS} category={(p) => p.name} value={(p) => p.sum} format="currency" />);
  const names = all(".pui-donut-name").map((name) => name.textContent);
  expect(names).toEqual(["Зарплаты", "Аренда офиса", "Сервисы", "Реклама", "Командировки", "Другое"]);
  expect(all(".pui-donut-value")[5]!.textContent).toBe(`76${NB}400${NB}₽`);
  const shares = all(".pui-donut-share").map((share) => Number(share.textContent!.replace("%", "").replace(",", ".")));
  expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  expect(all(".pui-donut-seg")).toHaveLength(6);
  expect(all(".pui-donut-seg")[5]!.classList.contains("pui-chart-gray")).toBe(true);
  expect($(".pui-donut-center b").textContent).toBe(`2,9${NB}млн${NB}₽`);
  expect($(".pui-donut-center span").textContent).toBe("Всего");
  // Таблица для диктора перечисляет все части
  expect(cells()).toHaveLength(7);
  expect(cells()[6]).toEqual(["Канцелярия", `12${NB}400${NB}₽`, "0,4%"]);
  expect(all("thead th").map((th) => th.textContent)).toEqual(["Значение", "Доля"]);
});

test("DonutChart: выбор части стрелками и мышью, в центре её значение и доля, Enter отдаёт строку, «Другое» не нажимается", async () => {
  const onClick = vi.fn();
  await show(<DonutChart ariaLabel="Расходы" data={PARTS.slice(0, 3)} category={(p) => p.name} value={(p) => p.sum} centerLabel="За год" onClick={onClick} />);
  expect($(".pui-donut-center span").textContent).toBe("За год");
  const body = $(".pui-donut-body");
  expect(body.getAttribute("role")).toBe("group");
  await press(body, "ArrowRight");
  await press(body, "ArrowDown");
  expect(all(".pui-donut-seg")[1]!.hasAttribute("data-active")).toBe(true);
  expect($(".pui-donut-ring").hasAttribute("data-active")).toBe(true);
  expect($(".pui-donut-center b").textContent).toBe(`420${NB}000`);
  expect($(".pui-donut-center span").textContent).toBe("17,2%");
  expect(live()).toBe(`Аренда офиса: 420${NB}000, 17,2%`);
  await press(body, "Enter");
  expect(onClick).toHaveBeenLastCalledWith(PARTS[1]);
  await pointer(all(".pui-donut-legend li")[2]!, "pointermove");
  expect(all(".pui-donut-legend li")[2]!.hasAttribute("data-active")).toBe(true);
  await click(all(".pui-donut-legend li")[0]!);
  expect(onClick).toHaveBeenLastCalledWith(PARTS[0]);
  await show(<DonutChart ariaLabel="Расходы" data={PARTS} category={(p) => p.name} value={(p) => p.sum} onClick={onClick} />);
  onClick.mockClear();
  await press($(".pui-donut-body"), "End");
  await press($(".pui-donut-body"), "Enter");
  expect(onClick).not.toHaveBeenCalled();
});

test("DonutChart: отрицательные пропущены с предупреждением, нули и пусто, заготовка", async () => {
  await show(<DonutChart ariaLabel="Части" data={[{ n: "А", v: 3 }, { n: "Б", v: -2 }, { n: "В", v: 0 }]} category={(p) => p.n} value={(p) => p.v} />);
  expect(all(".pui-donut-name").map((name) => name.textContent)).toEqual(["А"]);
  expect(all(".pui-donut-share").map((share) => share.textContent)).toEqual(["100%"]);
  expect(warns.mock.calls.join(" ")).toContain("отрицательные");
  // Одна часть без зазора: кольцо целиком
  expect(Number($(".pui-donut-seg").getAttribute("stroke-dasharray")!.split(" ")[0])).toBeCloseTo(2 * Math.PI * 42, 3);
  await show(<DonutChart ariaLabel="Части" data={[{ n: "А", v: 0 }]} category={(p) => p.n} value={(p) => p.v} />);
  expect($(".pui-donut-empty").textContent).toBe("Нет данных");
  expect(el.querySelector(".pui-donut-body")!.hasAttribute("tabindex")).toBe(false);
  await show(<DonutChart ariaLabel="Части" data={undefined as Part[] | undefined} category={(p) => p.name} value={(p) => p.sum} />);
  expect(el.querySelector(".pui-donut-wait")).not.toBeNull();
  expect($("figure").getAttribute("aria-busy")).toBe("true");
});

test("Sparkline: подпись для диктора с последним, наименьшим и наибольшим, меньше двух чисел ничего", async () => {
  await show(<Sparkline ariaLabel="Выручка" values={[120, 180, null, 175]} format="currency" width={96} />);
  const spark = $(".pui-spark");
  expect(spark.getAttribute("role")).toBe("img");
  expect(spark.getAttribute("aria-label")).toBe(`Выручка: последнее значение 175${NB}₽, наименьшее 120${NB}₽, наибольшее 180${NB}₽`);
  expect(spark.style.width).toBe("96px");
  expect(spark.style.height).toBe("32px");
  expect(spark.classList.contains("pui-chart-blue")).toBe(true);
  expect(el.querySelector(".pui-spark-fill")).not.toBeNull();
  // Одиночная точка после пропуска линии не даёт, но конец отмечен
  expect($(".pui-spark-line").getAttribute("d")!.match(/M/g)).toHaveLength(1);
  expect($<HTMLElement>(".pui-spark-dot").style.left).toBe("100%");
  await show(<Sparkline ariaLabel="Выручка" values={[5, 5, 5]} tone="green" area={false} height={20} />);
  expect(el.querySelector(".pui-spark-fill")).toBeNull();
  expect($<HTMLElement>(".pui-spark-dot").style.top).toBe("50%");
  // От нуля: ровный ряд идёт поверху, нули понизу, отрицательное опускает низ шкалы
  await show(<Sparkline ariaLabel="Выручка" values={[5, 5, 10]} fromZero />);
  expect($(".pui-spark-line").getAttribute("d")).toBe("M0,500L500,500L1000,0");
  await show(<Sparkline ariaLabel="Выручка" values={[7, 7]} fromZero />);
  expect($<HTMLElement>(".pui-spark-dot").style.top).toBe("0%");
  await show(<Sparkline ariaLabel="Выручка" values={[0, 0]} fromZero />);
  expect($<HTMLElement>(".pui-spark-dot").style.top).toBe("100%");
  await show(<Sparkline ariaLabel="Выручка" values={[-5, 5]} fromZero />);
  expect($(".pui-spark-line").getAttribute("d")).toBe("M0,1000L1000,0");
  await show(<Sparkline ariaLabel="Выручка" values={[5, null]} />);
  expect(el.innerHTML).toBe("");
  await show(<Sparkline ariaLabel="Выручка" values={[]} />);
  expect(el.innerHTML).toBe("");
});

test("Stat: с trend линия во всю ширину под числом, без него разметка прежняя", async () => {
  const before =
    '<div class="pui-stat"><div class="pui-stat-label">Выручка</div><div class="pui-stat-value">12 500</div><div class="pui-stat-hint">за месяц</div></div>';
  expect(renderToStaticMarkup(<Stat label="Выручка" value={12500} hint="за месяц" />).replace(/\u00a0/g, " ")).toBe(before);
  await show(<Stat label="Выручка" value={12500} hint="за месяц" trend={[1, 3, 2]} trendTone="green" />);
  // Линия стоит в зоне графика между числом и пояснением и ширину берёт у плашки
  expect([...$(".pui-stat").children].map((child) => child.className)).toEqual(["pui-stat-label", "pui-stat-value", "pui-stat-chart", "pui-stat-hint"]);
  const spark = $(".pui-spark");
  expect(spark.style.width).toBe("");
  expect(spark.style.height).toBe("40px");
  expect(spark.getAttribute("aria-label")).toBe("Выручка: последнее значение 2, наименьшее 1, наибольшее 3");
  // Шкала линии у показателя от нуля: единица из трёх стоит на трети высоты, а не на дне
  expect($(".pui-spark-line").getAttribute("d")).toBe("M0,666.7L500,0L1000,333.3");
  await show(<Stat label="Выручка" value={12500} trend={[1]} />);
  expect(el.querySelector(".pui-spark")).toBeNull();
  expect($(".pui-stat-value").textContent!.replace(/\s/g, " ")).toBe("12 500");
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-stat-chart > .pui-spark .pui-spark-dot { display: none; }");
  // У всех показателей зона графика одной высоты: в ряду плашек низ графиков на одной линии
  expect(css).toMatch(/\.pui-stat-chart \{[^}]*justify-content: flex-end;[^}]*height: 40px;/);
});

test("BarChart: start ставит аватар или значок перед подписью строки у горизонтальных полос", async () => {
  const data = [{ name: "Анна Смирнова", done: 7 }];
  await show(<BarChart ariaLabel="По исполнителям" data={data} category={(row) => row.name} start={(row) => <i data-start={row.name} />} orientation="horizontal" series={[{ label: "Готово", value: (row) => row.done }]} />);
  expect([...$(".pui-bar-name").children].map((child) => child.className)).toEqual(["pui-bar-start", "pui-bar-text", "pui-bar-head"]);
  expect($(".pui-bar-start > i").getAttribute("data-start")).toBe("Анна Смирнова");
});

test("Heatmap: клетка на строку и столбец, насыщенность в четыре ступени, значения в подсказке и таблице", async () => {
  const data = [
    { who: "Анна", day: "2026-12-14", count: 0 },
    { who: "Анна", day: "2026-12-15", count: 8 },
    { who: "Лев", day: "2026-12-14", count: 2 },
    { who: "Лев", day: "2026-12-15", count: 5 },
  ];
  await show(<Heatmap ariaLabel="Кто когда завершал" data={data} row={(cell) => cell.who} column={(cell) => cell.day} value={(cell) => cell.count} tone="green" />);
  expect($(".pui-heat").className).toBe("pui-chart pui-heat pui-chart-green");
  const cells = [...el.querySelectorAll(".pui-heat-grid .pui-heat-row:not(.pui-heat-axis) .pui-heat-cell")] as HTMLElement[];
  expect(cells.map((cell) => cell.dataset.level)).toEqual([undefined, "4", "1", "3"]);
  expect(cells[1]!.title).toBe("Анна, 15 декабря 2026: 8");
  expect([...el.querySelectorAll(".pui-heat-tick")].map((tick) => tick.textContent)).toEqual(["14 дек", "15 дек"]);
  expect([...el.querySelectorAll("tbody tr")].map((row) => row.textContent)).toEqual(["Анна08", "Лев25"]);
  // Сотрудник в строке с аватаром: start берёт первую клетку строки
  await show(<Heatmap ariaLabel="Кто когда завершал" data={data} row={(cell) => cell.who} start={(cell) => <i data-start={cell.who} />} column={(cell) => cell.day} value={(cell) => cell.count} />);
  expect([...el.querySelectorAll(".pui-heat-start > i")].map((mark) => mark.getAttribute("data-start"))).toEqual(["Анна", "Лев"]);
  // Пока данных нет, заготовка; без значений надпись
  await show(<Heatmap ariaLabel="Кто когда завершал" data={undefined} row={() => ""} column={() => ""} value={() => 0} />);
  expect($(".pui-heat").getAttribute("aria-busy")).toBe("true");
  await show(<Heatmap ariaLabel="Кто когда завершал" data={[]} row={() => ""} column={() => ""} value={() => 0} empty="Никто не завершал" />);
  expect($(".pui-heat-empty").textContent).toBe("Никто не завершал");
});

test("LineChart: ряд dashed пунктиром без заливки, в легенде пунктирная черта", async () => {
  const data = [
    { day: "2026-12-14", now: 3, before: 2 },
    { day: "2026-12-15", now: 5, before: 4 },
  ];
  await show(
    <LineChart
      ariaLabel="Закрытые заявки"
      data={data}
      category={(row) => row.day}
      area
      series={[
        { label: "Эта неделя", value: (row) => row.now, tone: "blue" },
        { label: "Прошлая неделя", value: (row) => row.before, tone: "blue", dashed: true },
      ]}
    />
  );
  expect([...el.querySelectorAll(".pui-line-path")].map((path) => path.getAttribute("class"))).toEqual(["pui-line-path pui-chart-blue", "pui-line-path pui-line-dashed pui-chart-blue"]);
  expect(el.querySelectorAll(".pui-line-fill").length).toBe(1);
  expect([...el.querySelectorAll(".pui-chart-legend .pui-chart-key")].map((key) => key.classList.contains("pui-chart-key-dashed"))).toEqual([false, true]);
});

test("Stat: bars столбиками, parts кольцом или полосой, goal кольцом с процентом, progress красится tone", async () => {
  await show(<Stat label="Завершено" value={27} bars={[2, 0, 4]} barsTone="green" />);
  const bars = $(".pui-stat-bars");
  expect(bars.className).toBe("pui-stat-bars pui-chart-green");
  expect(bars.getAttribute("aria-label")).toBe("Завершено по порядку: 2, 0, 4");
  const items = [...bars.children] as HTMLElement[];
  expect(items.map((bar) => bar.style.height)).toEqual(["50%", "6%", "100%"]);
  expect(items.map((bar) => bar.dataset.last)).toEqual([undefined, undefined, "true"]);
  expect([...$(".pui-stat").children].map((child) => child.className)).toEqual(["pui-stat-label", "pui-stat-value", "pui-stat-chart"]);
  // Части целого: без своего значения стоит их сумма, кольцо справа от числа, под ним части с числами
  const parts = [
    { label: "В работе", value: 5, tone: "blue" as const },
    { label: "Готово", value: 7, tone: "green" as const },
  ];
  await show(<Stat label="По этапам" parts={parts} />);
  expect($(".pui-stat-value").textContent).toBe("12");
  expect([...$(".pui-stat").children].map((child) => child.className)).toEqual(["pui-stat-label", "pui-stat-main", "pui-stat-legend"]);
  expect([...el.querySelectorAll(".pui-stat-ring-arc")].map((arc) => arc.getAttribute("class"))).toEqual(["pui-stat-ring-arc pui-chart-blue", "pui-stat-ring-arc pui-chart-green"]);
  expect([...el.querySelectorAll(".pui-stat-legend > li")].map((item) => item.textContent)).toEqual(["В работе5", "Готово7"]);
  // Те же части одной полосой в зоне графика: ширина части по её доле
  await show(<Stat label="По этапам" value={12} partsAs="bar" parts={parts} />);
  expect(el.querySelector(".pui-stat-ring")).toBeNull();
  expect(([...$(".pui-stat-split").children] as HTMLElement[]).map((part) => `${part.className} ${part.style.flexGrow}`)).toEqual(["pui-chart-blue 5", "pui-chart-green 7"]);
  // График справа от числа: линия или столбики встают в строку числа, зоны под числом нет
  await show(<Stat label="Завершено" value={27} trend={[1, 3, 2]} chartPlace="side" />);
  expect([...$(".pui-stat").children].map((child) => child.className)).toEqual(["pui-stat-label", "pui-stat-main"]);
  expect($(".pui-stat-side > .pui-spark")).not.toBeNull();
  await show(<Stat label="Заведено" value={30} bars={[1, 3, 2]} chartPlace="side" />);
  expect($(".pui-stat-side > .pui-stat-bars")).not.toBeNull();
  // Полукруг-шкала цели и аватары участников справа от числа
  await show(<Stat label="Индекс" value="4,3 из 5" goal={{ value: 4.3, max: 5, shape: "half" }} />);
  expect($(".pui-stat-ring").classList.contains("pui-stat-half")).toBe(true);
  expect($(".pui-stat-ring > b").textContent).toBe("86%");
  await show(<Stat label="Задачи спринта" value="12 из 20" people={[{ name: "Анна Смирнова" }, { name: "Лев Ковалёв" }]} progress={{ value: 12, max: 20 }} />);
  expect([...$(".pui-stat").children].map((child) => child.className)).toEqual(["pui-stat-label", "pui-stat-main", "pui-stat-chart"]);
  expect($(".pui-stat-main > .pui-stat-people")).not.toBeNull();
  // Загрузка: значение передали, но его ещё нет. Заготовки стоят на месте числа и графика, по переданным свойствам
  const none: { value?: number; days?: number[] } = {};
  await show(<Stat label="Завершено" value={none.value} trend={none.days} change={undefined} />);
  expect($(".pui-stat").getAttribute("aria-busy")).toBe("true");
  expect([...$(".pui-stat").children].map((child) => child.className)).toEqual(["pui-stat-label", "pui-stat-value pui-stat-wait", "pui-stat-chart pui-stat-wait-chart", "pui-stat-change pui-stat-wait-line", "pui-hidden"]);
  await show(<Stat label="Завершено" value={none.value} trend={none.days} chartPlace="side" />);
  expect($(".pui-stat-main > .pui-stat-side.pui-stat-wait-chart")).not.toBeNull();
  // Без значения совсем и null это не загрузка: прочерк
  await show(<Stat label="Завершено" value={null} />);
  expect($(".pui-stat-value").textContent).toBe("—");
  // Кольцо цели: процент внутри и имя для диктора
  await show(<Stat label="План" value={1285} aside="из 1 800" goal={{ value: 1285, max: 1800, tone: "green" }} />);
  expect($(".pui-stat-ring").getAttribute("aria-label")).toBe("План: 71% от цели");
  expect($(".pui-stat-ring > b").textContent).toBe("71%");
  await show(<Stat label="Просрочено" value={3} progress={{ value: 3, max: 11, segments: true, tone: "red" }} />);
  expect($(".pui-progress").classList.contains("pui-progress-red")).toBe(true);
});

test("Stat: note на строке значения, change последней строкой со стрелкой, знаком и цветом", async () => {
  const line = () => $(".pui-stat-change").textContent;
  await show(<Stat label="Ошибки" value={56} aside="0,2% вызовов" change={{ value: 12 }} />);
  const figure = $(".pui-stat-figure");
  expect([...figure.children].map((child) => [child.className, child.textContent])).toEqual([
    ["pui-stat-value", "56"],
    ["pui-stat-note", "0,2% вызовов"],
  ]);
  // Без better строка серая: у числа вызовов хорошей стороны нет
  expect($(".pui-stat").lastElementChild!.className).toBe("pui-stat-change");
  expect(line()).toBe("+12% к прошлому периоду");
  expect($(".pui-stat-change path").getAttribute("d")).toBe("M7 7h10v10M7 17 17 7");
  // Падение ошибок это хорошо: зелёная строка, стрелка вниз, минус и дробь по-русски, диктору сказано словами
  await show(<Stat label="Ошибки" value={56} change={{ value: -3.52, better: "down" }} />);
  expect($(".pui-stat-change").className).toBe("pui-stat-change pui-stat-change-good");
  expect(line()).toBe("−3,5% к прошлому периоду, это лучше");
  expect($(".pui-stat-change path").getAttribute("d")).toBe("M0 0m7 7 10 10M17 7v10H7");
  await show(<Stat label="Ошибки" value={56} change={{ value: 12, better: "down", label: "к ноябрю" }} />);
  expect($(".pui-stat-change").className).toBe("pui-stat-change pui-stat-change-bad");
  expect(line()).toBe("+12% к ноябрю, это хуже");
  await show(<Stat label="Выручка" value={56} change={{ value: 4, better: "up" }} />);
  expect($(".pui-stat-change").className).toBe("pui-stat-change pui-stat-change-good");
  // Сравнить не с чем и без изменений: серая строка без стрелки
  await show(<Stat label="Ошибки" value={0} change={{ value: null, better: "down" }} />);
  expect([$(".pui-stat-change").className, line(), el.querySelector(".pui-stat-change svg")]).toEqual(["pui-stat-change", "Мало данных для сравнения", null]);
  await show(<Stat label="Ошибки" value={0} change={{ value: 0, better: "down" }} />);
  expect([$(".pui-stat-change").className, line()]).toEqual(["pui-stat-change", "0% к прошлому периоду"]);
  // Пустая подпись строку значения не меняет
  await show(<Stat label="Ошибки" value={56} aside="" />);
  expect(el.querySelector(".pui-stat-figure")).toBeNull();
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-stat-change-good { color: var(--pachca-green); }");
  expect(css).toContain(".pui-stat-change-bad { color: var(--pachca-red); }");
  // Подпись, которой рядом с числом тесно, встаёт строкой под ним целиком, а не режется многоточием
  expect(css).toContain(".pui-stat-figure { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; min-width: 0; }");
  expect(css).not.toMatch(/\.pui-stat-note \{[^}]*(ellipsis|nowrap)/);
});

test("Stat: info ставит значок с пояснением, onClick и render открывают всю плашку", async () => {
  const opened = vi.fn();
  await show(<Stat label="Ошибки" value={56} info="Вызовы, которые закончились отказом" onClick={opened} />);
  const stat = $(".pui-stat");
  expect(stat.className).toBe("pui-stat pui-stat-opens");
  // Название и есть кнопка: её область нажатия растянута на плашку, а значок пояснения стоит поверх
  const open = $<HTMLButtonElement>(".pui-stat-label > button.pui-open.pui-stat-open");
  expect(open.textContent).toBe("Ошибки");
  const info = $<HTMLButtonElement>(".pui-stat > button.pui-stat-info");
  expect(info.getAttribute("aria-label")).toBe("Пояснение «Ошибки»");
  expect(document.querySelector(".pui-info-tip")).toBeNull();
  await click(info);
  expect(opened).not.toHaveBeenCalled();
  const panel = document.querySelector<HTMLElement>(".pui-info-tip");
  assert.ok(panel);
  expect(panel.textContent).toBe("Вызовы, которые закончились отказом");
  expect(panel.getAttribute("aria-labelledby")).toBe(info.id);
  await press(panel, "Escape");
  await click(open);
  expect(opened).toHaveBeenCalledTimes(1);
  await show(<Stat label="Ошибки" value={56} render={<a href="/errors" />} />);
  const link = $<HTMLAnchorElement>(".pui-stat-label > a.pui-open.pui-stat-open");
  expect([link.getAttribute("href"), link.textContent]).toEqual(["/errors", "Ошибки"]);
  expect(el.querySelector(".pui-stat-info")).toBeNull();
  await show(<Stat label="Ошибки" value={56} />);
  expect($(".pui-stat").className).toBe("pui-stat");
  expect($(".pui-stat-label").innerHTML).toBe("Ошибки");
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  // Наведение только там, где оно есть, палец получает место нажатия 44 вокруг значка 18
  expect(css).toMatch(/@media \(hover: hover\) \{\n    :where\(\.pui-stat-opens\):hover \{ background-image: linear-gradient\(var\(--pui-card-accent\), var\(--pui-card-accent\)\); \}\n    \.pui-info-more:hover \{ color: var\(--pachca-primary\); \}/);
  // Область нажатия названия лежит поверх линии, значок пояснения поверх неё
  expect(css).toContain("button.pui-info:not(.pui-info-more) { cursor: default; }");
  expect(css).toContain(".pui-stat-open::after { z-index: 1; }");
  expect(css).toContain(".pui-stat-opens > .pui-stat-info { z-index: 2; }");
  expect(css).toMatch(/@media \(pointer: coarse\) \{\n    \.pui-info::after \{ content: ""; position: absolute; inset: -13px; \}/);
  expect(css).toContain(".pui-stat:has(> .pui-stat-info) > .pui-stat-label { padding-right: 24px; }");
});

test("графики принимают класс, стиль, id и ref", async () => {
  const refs: Record<string, Element | null> = {};
  const keep = (name: string) => (node: Element | null) => void (refs[name] = node);
  await show(
    <>
      <BarChart ref={keep("bar")} id="bar" className="mine" style={{ marginTop: 3 }} ariaLabel="А" data={MONTHS} category={(m) => m.month} series={money} />
      <LineChart ref={keep("line")} className="mine" ariaLabel="Б" data={MONTHS} category={(m) => m.month} series={money} />
      <DonutChart ref={keep("donut")} className="mine" ariaLabel="В" data={PARTS} category={(p) => p.name} value={(p) => p.sum} />
      <Sparkline ref={keep("spark")} className="mine" ariaLabel="Г" values={[1, 2]} />
    </>
  );
  for (const name of ["bar", "line", "donut", "spark"]) {
    expect(refs[name]).toBeInstanceOf(HTMLElement);
    expect(refs[name]!.classList.contains("mine")).toBe(true);
  }
  expect($<HTMLElement>("#bar").style.marginTop).toBe("3px");
  expect($<HTMLElement>("#bar").style.getPropertyValue("--pui-chart-height")).toBe("240px");
});

test("css графиков: цвета только переменными, движение убирается по просьбе системы", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/ui/css/74-charts.css", "utf8");
  const rules = css.slice(css.indexOf(".pui-chart-blue {"));
  expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|oklch\(|rgb\(/i);
  expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  expect(css).not.toMatch(/@media \((min|max)-width/);
});
