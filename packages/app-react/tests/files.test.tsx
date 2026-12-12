import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FileImage } from "../src/index.ts";
import { Attachment } from "../src/ui/Attachment.tsx";
import { Avatar } from "../src/ui/Avatar.tsx";
import { Gallery } from "../src/ui/Gallery.tsx";
import { Lightbox } from "../src/ui/Lightbox.tsx";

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

test("не загрузилась без свежего адреса: следующий адрес того же файла из запроса пробуется сам", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  show(first);
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(img()?.getAttribute("src")).toBe(first);
  const fresh = signed(id, T0 + 30 * 60_000, "b");
  show(fresh);
  expect(img()?.getAttribute("src")).toBe(fresh);
});

test("Avatar: буквы после ошибки, новый адрес того же файла пробует картинку снова", () => {
  const id = newUuid();
  act(() => root.render(<Avatar name="Иван Петров" src={signed(id, T0 + 20 * 60_000, "a")} />));
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(img()).toBeNull();
  const fresh = signed(id, T0 + 30 * 60_000, "b");
  act(() => root.render(<Avatar name="Иван Петров" src={fresh} />));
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

test("Gallery держит адрес файла: новый адрес загруженной картинки без кружка и без новой загрузки, истёкший берёт свежий", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  const fresh = signed(id, T0 + 30 * 60_000, "b");
  const tile = () => host.querySelector(".pui-gallery-one")!;
  act(() => root.render(<Gallery images={[{ src: first, alt: "Офис", width: 800, height: 600 }]} />));
  act(() => img()!.dispatchEvent(new Event("load")));
  expect(tile().hasAttribute("data-loaded")).toBe(true);
  act(() => root.render(<Gallery images={[{ src: fresh, alt: "Офис", width: 800, height: 600 }]} />));
  expect(img()?.getAttribute("src")).toBe(first);
  expect(tile().hasAttribute("data-loaded")).toBe(true);
  expect(tile().querySelector(".pui-spinner")).toBeNull();
  // Адрес истёк, пока картинка грузилась: не значок сломанной, а свежий адрес
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(img()?.getAttribute("src")).toBe(fresh);
  expect(tile().querySelector(".pui-icon")).toBeNull();
  act(() => img()!.dispatchEvent(new Event("error")));
  expect(tile().querySelector(".pui-icon")).not.toBeNull();
});

test("Attachment держит адрес миниатюры: новый адрес того же файла не перекачивает её", () => {
  const id = newUuid();
  const first = signed(id, T0 + 20 * 60_000, "a");
  act(() => root.render(<Attachment name="Фото.jpg" thumbnail={first} />));
  act(() => root.render(<Attachment name="Фото.jpg" thumbnail={signed(id, T0 + 30 * 60_000, "b")} />));
  expect(img()?.getAttribute("src")).toBe(first);
});

test("Lightbox держит адрес файла: картинка не перекачивается, документ и видео не читаются заново, истёкший берёт свежий", async () => {
  const fetches: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (src: string) => (fetches.push(src), src.includes("sig=x") ? new Response("", { status: 403 }) : new Response("<h1>Отчёт</h1>"))));
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:x");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const photo = newUuid();
  const report = newUuid();
  const files = (sig: string, exp: number) => [
    { src: signed(photo, exp, sig), name: "Офис.jpg" },
    { src: signed(report, exp, sig), name: "Отчёт.html" },
  ];
  const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));
  const picture = () => document.querySelector<HTMLImageElement>(".pui-lightbox-image")!;
  await act(async () => root.render(<Lightbox files={files("a", T0 + 20 * 60_000)} onClose={() => {}} />));
  const first = picture().getAttribute("src");
  act(() => picture().dispatchEvent(new Event("load")));
  await act(async () => root.render(<Lightbox files={files("b", T0 + 30 * 60_000)} onClose={() => {}} />));
  expect(picture().getAttribute("src")).toBe(first);
  expect(picture().hasAttribute("data-loaded")).toBe(true);
  await act(async () => document.querySelector<HTMLElement>('button[aria-label="Дальше по файлам"]')!.click());
  await settle();
  expect(document.querySelector("iframe")?.getAttribute("srcdoc")).toContain("Отчёт");
  expect(fetches).toEqual([signed(report, T0 + 30 * 60_000, "b")]);
  await act(async () => root.render(<Lightbox files={files("c", T0 + 40 * 60_000)} onClose={() => {}} />));
  await settle();
  expect(fetches).toHaveLength(1);
  // Адрес документа не прочитался: просмотр берёт свежий из запроса, а не пишет «Не удалось открыть»
  const late = newUuid();
  fetches.length = 0;
  await act(async () => root.render(<Lightbox files={[{ src: signed(late, T0 + 20 * 60_000, "x"), name: "План.md" }]} onClose={() => {}} />));
  await act(async () => root.render(<Lightbox files={[{ src: signed(late, T0 + 30 * 60_000, "y"), name: "План.md" }]} onClose={() => {}} />));
  await settle();
  expect(fetches).toEqual([signed(late, T0 + 20 * 60_000, "x"), signed(late, T0 + 30 * 60_000, "y")]);
  expect(document.querySelector(".pui-lightbox-stage")!.textContent).not.toContain("Не удалось открыть");
  vi.unstubAllGlobals();
});
