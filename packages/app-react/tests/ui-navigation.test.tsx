import assert from "node:assert/strict";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Breadcrumb } from "../src/ui/Breadcrumb.tsx";
import { Pagination, pagesOf } from "../src/ui/Pagination.tsx";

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
  expect($(".pui-pagination-status").textContent).toBe("1 из 12");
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
