import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Breadcrumb } from "../src/ui/Breadcrumb.tsx";
import { Pagination, pagesOf } from "../src/ui/Pagination.tsx";
import { Calendar } from "../src/ui/Calendar.tsx";
import { Sidebar } from "../src/ui/Sidebar.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(async () => {
  await act(async () => root.unmount());
  expect(errors.mock.calls.filter(([first]) => typeof first === "string")).toEqual([]);
  el.remove();
  for (const left of document.querySelectorAll(".pui-toast, .pui-host")) left.remove();
  vi.restoreAllMocks();
});

const show = (node: ReactNode) => act(async () => root.render(node));
const $ = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = el): E => {
  const found = scope.querySelector<E>(selector);
  assert.ok(found, selector);
  return found;
};
const all = (selector: string, scope: ParentNode = el) => [...scope.querySelectorAll<HTMLElement>(selector)];
const click = (target: HTMLElement) =>
  act(async () => {
    target.click();
  });
const numbers = () => all(".pui-pagination-numbers > *").map((node) => node.textContent);

test("pagesOf: все номера до семи, дальше первая, последняя и окно с многоточием", () => {
  expect(pagesOf(1, 1)).toEqual([1]);
  expect(pagesOf(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(pagesOf(1, 12)).toEqual([1, 2, 3, 4, "gap", 12]);
  expect(pagesOf(3, 12)).toEqual([1, 2, 3, 4, "gap", 12]);
  expect(pagesOf(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
  expect(pagesOf(10, 12)).toEqual([1, "gap", 9, 10, 11, 12]);
  expect(pagesOf(12, 12)).toEqual([1, "gap", 9, 10, 11, 12]);
  // Пропущен один номер: вместо многоточия сам номер
  expect(pagesOf(5, 8)).toEqual([1, "gap", 4, 5, 6, 7, 8]);
  expect(pagesOf(4, 9)).toEqual([1, 2, 3, 4, 5, "gap", 9]);
  for (const pages of [8, 9, 20, 100]) for (let page = 1; page <= pages; page++) expect(pagesOf(page, pages)).toContain(page);
});

test("Pagination: меньше двух страниц ничего не рисует, номера, текущая отмечена, края отключены", async () => {
  await show(<Pagination page={1} pages={1} onPageChange={() => {}} />);
  expect(el.querySelector("nav")).toBeNull();
  await show(<Pagination page={1} pages={12} onPageChange={() => {}} />);
  expect($("nav").getAttribute("aria-label")).toBe("Страницы");
  expect(numbers()).toEqual(["1", "2", "3", "4", "…", "12"]);
  expect($("[aria-current=page]").textContent).toBe("1");
  expect($<HTMLButtonElement>('button[aria-label="Предыдущая страница"]').disabled).toBe(true);
  expect($<HTMLButtonElement>('button[aria-label="Следующая страница"]').disabled).toBe(false);
  expect($(".pui-pagination-status").textContent).toBe("Страница 1 из 12");
  // Строка видна только в узком месте, где номеров нет: диктор её читает
  expect($(".pui-pagination-status").hasAttribute("aria-hidden")).toBe(false);
  expect($('button[aria-label="Страница 4"]').getAttribute("aria-current")).toBeNull();
  await show(<Pagination page={12} pages={12} label="Заявки, страницы" onPageChange={() => {}} />);
  expect($("nav").getAttribute("aria-label")).toBe("Заявки, страницы");
  expect($<HTMLButtonElement>('button[aria-label="Следующая страница"]').disabled).toBe(true);
  await show(<Pagination page={99} pages={12} onPageChange={() => {}} />);
  expect($("[aria-current=page]").textContent).toBe("12");
});

test("Pagination: переход номером, вперёд, назад; текущая страница не вызывает обработчик", async () => {
  const onPageChange = vi.fn();
  await show(<Pagination page={6} pages={12} onPageChange={onPageChange} />);
  await click($('button[aria-label="Страница 7"]'));
  expect(onPageChange).toHaveBeenLastCalledWith(7);
  await click($('button[aria-label="Следующая страница"]'));
  expect(onPageChange).toHaveBeenLastCalledWith(7);
  await click($('button[aria-label="Предыдущая страница"]'));
  expect(onPageChange).toHaveBeenLastCalledWith(5);
  await click($('button[aria-label="Страница 12"]'));
  expect(onPageChange).toHaveBeenLastCalledWith(12);
  onPageChange.mockClear();
  await click($('button[aria-label="Страница 6"]'));
  expect(onPageChange).not.toHaveBeenCalled();
});

test("Pagination: пока промис идёт, кнопки заняты, отказ уведомлением", async () => {
  let finish!: () => void;
  const wait = new Promise<void>((done) => (finish = done));
  await show(<Pagination page={2} pages={5} onPageChange={() => wait} />);
  await click($('button[aria-label="Страница 4"]'));
  expect($("nav").getAttribute("aria-busy")).toBe("true");
  expect(all("nav button").filter((button) => !button.hasAttribute("aria-current")).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
  await act(async () => finish());
  expect($("nav").getAttribute("aria-busy")).toBeNull();
  await show(<Pagination page={2} pages={5} onPageChange={() => Promise.reject(new Error("Сервер не ответил"))} />);
  await click($('button[aria-label="Страница 3"]'));
  expect(document.body.textContent).toContain("Не получилось");
});

test("Breadcrumb: ссылки на верхние уровни, текущая страница без ссылки, разделители", async () => {
  await show(
    <Breadcrumb
      items={[
        { label: "Проекты", render: <a href="/projects" /> },
        { label: "Офис", render: <a href="/projects/office" /> },
        { label: "Переезд" },
      ]}
    />
  );
  expect($("nav").getAttribute("aria-label")).toBe("Путь");
  const links = all("a.pui-breadcrumb-link");
  expect(links.map((link) => link.textContent)).toEqual(["Проекты", "Офис"]);
  expect(links.map((link) => link.getAttribute("href"))).toEqual(["/projects", "/projects/office"]);
  expect($("[aria-current=page]").textContent).toBe("Переезд");
  expect($("[aria-current=page]").tagName).toBe("SPAN");
  expect(all(".pui-breadcrumb-item > .pui-icon")).toHaveLength(2);
  // Сжатие в узком месте: первый уровень помечен дальним, многоточие стоит за ним
  expect(all(".pui-breadcrumb-item").map((item) => item.hasAttribute("data-far"))).toEqual([true, false, false]);
  expect(all(".pui-breadcrumb-more")).toHaveLength(1);
});

test("Breadcrumb: у двух уровней многоточия нет, пусто ничего не рисует, уровень без ссылки это текст, класс и id", async () => {
  await show(<Breadcrumb items={[{ label: "Проекты", render: <a href="/p" /> }, { label: "Офис" }]} id="path" className="mine" label="Где вы" />);
  expect(el.querySelector(".pui-breadcrumb-more")).toBeNull();
  expect($("nav").id).toBe("path");
  expect($("nav").classList.contains("mine")).toBe(true);
  expect($("nav").getAttribute("aria-label")).toBe("Где вы");
  await show(<Breadcrumb items={[{ label: "Проекты" }, { label: "Офис" }, { label: "Заявка" }, { label: "Правка" }]} />);
  expect(all("a")).toHaveLength(0);
  expect(all(".pui-breadcrumb-item").map((item) => item.hasAttribute("data-far"))).toEqual([true, true, false, false]);
  await show(<Breadcrumb items={[]} />);
  expect(el.querySelector("nav")).toBeNull();
});

const ITEMS = [
  { id: "general", label: "Общие", icon: "settings" as const },
  { title: "Доступ", items: [{ id: "people", label: "Сотрудники", icon: "user" as const, count: 12 }, { id: "roles", label: "Роли", icon: "key-round" as const, disabled: true }] },
];

test("Sidebar: пункты и группы, выбранный по value, нажатие отдаёт id, недоступный не нажимается, число и содержимое", async () => {
  const onChange = vi.fn();
  await show(
    <Sidebar items={ITEMS} value="general" onChange={onChange} header={<b>Офис</b>} footer={<i>Версия 3</i>}>
      <p>Экран раздела</p>
    </Sidebar>
  );
  expect($("nav").getAttribute("aria-label")).toBe("Разделы");
  expect(all(".pui-sidebar-item").map((item) => item.getAttribute("data-label"))).toEqual(["Общие", "Сотрудники", "Роли"]);
  expect(all(".pui-sidebar-item").map((item) => item.getAttribute("aria-current"))).toEqual(["page", null, null]);
  expect($('[role="group"]').getAttribute("aria-label")).toBe("Доступ");
  expect($(".pui-sidebar-title").textContent).toBe("Доступ");
  expect($(".pui-sidebar-count").textContent).toBe("12");
  expect($(".pui-sidebar-header").textContent).toBe("Офис");
  expect($(".pui-sidebar-footer").textContent).toBe("Версия 3");
  expect($(".pui-sidebar-content").textContent).toBe("Экран раздела");
  expect(all(".pui-sidebar-item")[2]!.hasAttribute("disabled")).toBe(true);
  await click(all(".pui-sidebar-item")[1]!);
  expect(onChange).toHaveBeenLastCalledWith("people");
  await click(all(".pui-sidebar-item")[2]!);
  expect(onChange).toHaveBeenCalledTimes(1);
  await show(<Sidebar items={ITEMS} value="people" onChange={onChange} label="Настройки" />);
  expect(all(".pui-sidebar-item").map((item) => item.getAttribute("aria-current"))).toEqual([null, "page", null]);
  expect($("nav").getAttribute("aria-label")).toBe("Настройки");
  // Название раздела на кнопке узкого меню: своим элементом с многоточием, стрелка рядом в той же строке
  expect($(".pui-sidebar-toggle").textContent).toBe("Сотрудники");
  expect($(".pui-sidebar-toggle-text").textContent).toBe("Сотрудники");
  expect($(".pui-sidebar-toggle-text").nextElementSibling?.tagName.toLowerCase()).toBe("svg");
  expect(readFileSync("src/ui/css/20-layout.css", "utf8")).toMatch(/\.pui-sidebar-toggle \.pui-button-text \{ display: flex;/);
});

test("Sidebar: пункты ссылками роутера, aria-current ставит роутер, свёрнутое меню и кнопка сворачивания", async () => {
  const onCollapsedChange = vi.fn();
  await show(
    <Sidebar
      items={[
        { id: "a", label: "Общие", icon: "settings", render: <a href="/general" aria-current="page" /> },
        { id: "b", label: "Сотрудники", icon: "user", count: 120, render: <a href="/people" /> },
      ]}
      collapsed
      onCollapsedChange={onCollapsedChange}
    />
  );
  expect(all("a.pui-sidebar-item").map((link) => link.getAttribute("href"))).toEqual(["/general", "/people"]);
  expect($(".pui-sidebar-layout").hasAttribute("data-collapsed")).toBe(true);
  // В свёрнутом меню подпись спрятана: диктор слышит название вместе с числом в углу значка
  expect(all(".pui-sidebar-item").map((item) => item.getAttribute("aria-label"))).toEqual(["Общие", "Сотрудники, 99+"]);
  expect($(".pui-sidebar-toggle").textContent).toBe("Общие");
  // Роутер переставил отметку: кнопка узкого меню называет новый раздел, наблюдатель один на всё время
  await act(async () => {
    all("a.pui-sidebar-item")[0]!.removeAttribute("aria-current");
    all("a.pui-sidebar-item")[1]!.setAttribute("aria-current", "page");
  });
  await act(async () => new Promise((done) => setTimeout(done, 0)));
  expect($(".pui-sidebar-toggle").textContent).toBe("Сотрудники");
  const collapse = $('button[aria-label="Развернуть меню"]');
  await click(collapse);
  expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
  await show(<Sidebar items={[{ id: "a", label: "Общие", icon: "settings" }]} onCollapsedChange={onCollapsedChange} />);
  expect($(".pui-sidebar-layout").hasAttribute("data-collapsed")).toBe(false);
  expect(all(".pui-sidebar-item")[0]!.getAttribute("aria-label")).toBeNull();
  await click($('button[aria-label="Свернуть меню"]'));
  expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
  // Без onCollapsedChange кнопки сворачивания нет, даже при collapsed
  await show(<Sidebar items={[{ id: "a", label: "Общие" }]} collapsed />);
  expect(el.querySelector(".pui-sidebar-collapse")).toBeNull();
  expect($(".pui-sidebar-layout").hasAttribute("data-collapsed")).toBe(false);
});

test("Sidebar: пункты без группы подряд в одной группе, число больше 99 это «99+», класс, id и ref на внешней рамке", async () => {
  let frame: HTMLDivElement | null = null;
  await show(
    <Sidebar
      ref={(node) => {
        frame = node;
      }}
      id="menu"
      className="mine"
      items={[
        { id: "a", label: "Входящие", count: 120 },
        { id: "b", label: "Задачи", count: 99 },
        { title: "Справочники", items: [{ id: "c", label: "Отделы", count: "50+" }] },
        { id: "d", label: "Архив" },
        { id: "e", label: "Корзина" },
      ]}
    />
  );
  // Строки без группы вплотную: «Входящие» и «Задачи» в одной группе, «Архив» и «Корзина» в другой, отступ только между группами
  expect(all(".pui-sidebar-group").map((group) => all(".pui-sidebar-item", group).map((item) => item.getAttribute("data-label")))).toEqual([
    ["Входящие", "Задачи"],
    ["Отделы"],
    ["Архив", "Корзина"],
  ]);
  expect(all(".pui-sidebar-group").map((group) => group.getAttribute("role"))).toEqual([null, "group", null]);
  expect(all(".pui-sidebar-count").map((count) => count.textContent)).toEqual(["99+", "99", "50+"]);
  // Рамка снаружи: она контейнер, и по её ширине перестраиваются и сетка, и кнопка узкого меню
  expect(frame).toBe($(".pui-sidebar-frame"));
  expect($(".pui-sidebar-frame").id).toBe("menu");
  expect($(".pui-sidebar-frame").classList.contains("mine")).toBe(true);
  expect($(".pui-sidebar-frame > .pui-sidebar-layout > nav.pui-sidebar")).toBeTruthy();
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-sidebar-frame { container: pui / inline-size;");
  expect(css).not.toMatch(/\.pui-sidebar-layout \{[^}]*container:/);
});

test("Sidebar: кнопка узкого меню открывает список, выбор пункта закрывает его", async () => {
  await show(<Sidebar items={ITEMS} value="general" onChange={() => {}} />);
  const toggle = $<HTMLButtonElement>(".pui-sidebar-toggle");
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect($("nav").hasAttribute("data-open")).toBe(false);
  await click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect($("nav").hasAttribute("data-open")).toBe(true);
  expect(toggle.getAttribute("aria-controls")).toBe($(".pui-sidebar-panel").id);
  await click(all(".pui-sidebar-item")[1]!);
  expect($("nav").hasAttribute("data-open")).toBe(false);
});

test("Calendar: открыт сразу на месяце выбранного дня, нажатие дня отдаёт дату, min и max закрывают дни, подпись и недоступность", async () => {
  const onChange = vi.fn();
  await show(<Calendar label="Дата приёма" value="2026-12-09" onChange={onChange} min="2026-12-03" max="2026-12-20" />);
  expect($('[role="group"]').getAttribute("aria-labelledby")).not.toBeNull();
  expect($(".pui-calendar-title").textContent).toContain("Декабрь");
  expect($('[aria-selected="true"]').textContent).toBe("9");
  const day = (n: number) => all(".pui-calendar-day").find((button) => button.textContent === String(n) && !button.closest("[data-outside]"))!;
  expect((day(2) as HTMLButtonElement).disabled).toBe(true);
  expect((day(21) as HTMLButtonElement).disabled).toBe(true);
  await click(day(15));
  expect(onChange).toHaveBeenLastCalledWith("2026-12-15");
  await click(day(21));
  expect(onChange).toHaveBeenCalledTimes(1);
  await show(<Calendar label="Дата" value="" onChange={onChange} disabled />);
  expect($(".pui-calendar-inline").hasAttribute("inert")).toBe(true);
  expect(el.querySelector('[aria-selected="true"]')).toBeNull();
});
