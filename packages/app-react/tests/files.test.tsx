import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FileImage } from "../src/index.ts";
import { Avatar } from "../src/ui/Avatar.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Окно подписи 10 минут, адрес действует до конца следующего: как у ctx.files.url платформы
const T0 = Date.UTC(2026, 11, 8, 12, 0, 0);
let n = 0;
const newUuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const signed = (uuid: string, expMs: number, sig: string) => `/_files/${uuid}?exp=${Math.floor(expMs / 1000)}&sig=${sig}`;

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const show = (src: string | null | undefined) => act(() => root.render(<FileImage src={src} alt="" />));
const img = () => host.querySelector("img");
const remount = (src: string) => {
  act(() => root.render(<></>));
  show(src);
};

test("картинка на экране не перекачивается: новый адрес того же файла не меняет src", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  show(first);
  vi.setSystemTime(T0 + 12 * 60_000);
  show(signed(id, T0 + 30 * 60_000, "b"));
  expect(img()?.getAttribute("src")).toBe(first);
});

test("картинка на экране не перекачивается и после истечения её адреса: загруженной подпись не нужна", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  show(first);
  vi.setSystemTime(T0 + 25 * 60_000);
  show(signed(id, T0 + 40 * 60_000, "b"));
  expect(img()?.getAttribute("src")).toBe(first);
});

test("новый показ того же файла берёт прошлый адрес, пока он действует: браузер найдёт картинку в кэше", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  show(first);
  vi.setSystemTime(T0 + 12 * 60_000);
  remount(signed(id, T0 + 30 * 60_000, "b"));
  expect(img()?.getAttribute("src")).toBe(first);
});

test("после истечения прошлого адреса новый показ берёт свежий", () => {
  const id = newUuid();
  show(signed(id, T0 + 20 * 60_000, "a"));
  vi.setSystemTime(T0 + 20 * 60_000);
  const fresh = signed(id, T0 + 40 * 60_000, "b");
  remount(fresh);
  expect(img()?.getAttribute("src")).toBe(fresh);
});

test("адрес, которому осталось меньше 30 секунд, считается истёкшим", () => {
  const id = newUuid();
  show(signed(id, T0 + 20 * 60_000, "a"));
  vi.setSystemTime(T0 + 20 * 60_000 - 29_000);
  const fresh = signed(id, T0 + 40 * 60_000, "b");
  remount(fresh);
  expect(img()?.getAttribute("src")).toBe(fresh);
});

test("ошибка загрузки переключает на последний адрес из запроса и вызывает свой onError", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  const errors: string[] = [];
  act(() => root.render(<FileImage src={first} alt="" onError={() => errors.push("x")} />));
  const fresh = signed(id, T0 + 30 * 60_000, "b");
  act(() => root.render(<FileImage src={fresh} alt="" onError={() => errors.push("x")} />));
  expect(img()?.getAttribute("src")).toBe(first);
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(img()?.getAttribute("src")).toBe(fresh);
  expect(errors).toEqual(["x"]);
  // Следующий показ уже со свежим адресом
  remount(signed(id, T0 + 40 * 60_000, "c"));
  expect(img()?.getAttribute("src")).toBe(fresh);
});

test("другой файл показывается сразу", () => {
  const a = signed(newUuid(), T0 + 20 * 60_000, "a");
  const b = signed(newUuid(), T0 + 20 * 60_000, "a");
  show(a);
  show(b);
  expect(img()?.getAttribute("src")).toBe(b);
});

test("адрес не из ctx.files.url отдаётся как есть, без адреса картинки нет", () => {
  show("/assets/logo.png");
  expect(img()?.getAttribute("src")).toBe("/assets/logo.png");
  show("/assets/other.png");
  expect(img()?.getAttribute("src")).toBe("/assets/other.png");
  show(null);
  expect(img()).toBeNull();
});

test("Avatar держит адрес файла так же: новый адрес не перекачивает, ошибка берёт свежий, вторая ошибка оставляет буквы", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  const fresh = signed(id, T0 + 30 * 60_000, "b");
  act(() => root.render(<Avatar name="Иван Петров" src={first} />));
  act(() => root.render(<Avatar name="Иван Петров" src={fresh} />));
  expect(img()?.getAttribute("src")).toBe(first);
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(img()?.getAttribute("src")).toBe(fresh);
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(img()).toBeNull();
  expect(host.textContent).toBe("ИП");
});
