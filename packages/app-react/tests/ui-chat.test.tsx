import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Attachment } from "../src/ui/Attachment.tsx";
import { Avatar } from "../src/ui/Avatar.tsx";
import { Bubble } from "../src/ui/Bubble.tsx";
import { Dialog } from "../src/ui/Dialog.tsx";
import { Gallery } from "../src/ui/Gallery.tsx";
import { Lightbox } from "../src/ui/Lightbox.tsx";
import { IconButton } from "../src/ui/IconButton.tsx";
import { MessageDivider } from "../src/ui/MessageDivider.tsx";
import { MessageInput } from "../src/ui/MessageInput.tsx";
import { Message } from "../src/ui/Message.tsx";
import { MessageList } from "../src/ui/MessageList.tsx";
import { Questionnaire } from "../src/ui/Questionnaire.tsx";
import { ActivityLog } from "../src/ui/ActivityLog.tsx";
import { withTheme } from "../src/ui/internal/preview.tsx";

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
  for (const left of document.querySelectorAll(".pui-toast, .pui-host, .pui-tip")) left.remove();
  vi.restoreAllMocks();
});

const show = (node: ReactNode) => act(async () => root.render(node));
const $ = <E extends Element = HTMLElement>(selector: string, scope: ParentNode = el): E => {
  const found = scope.querySelector<E>(selector);
  assert.ok(found, selector);
  return found;
};
const all = (selector: string, scope: ParentNode = el) => [...scope.querySelectorAll<HTMLElement>(selector)];
const click = (target: HTMLElement) => act(async () => void target.click());

test("Message: аватар, имя со временем рядом, подряд идущие со временем на месте аватара, метка «Бот»", async () => {
  await show(
    <>
      <Message name="Дарья Титова" time="10:42">Привет</Message>
      <Message>Продолжение</Message>
      <Message time="10:43">Ещё</Message>
      <Message name="Игорь Смирнов" time="10:44">Ответ</Message>
      <Message name="Ассистент" bot icon="bot" time="10:45">Бот</Message>
      <Message icon="bot" time="10:46">Без имени</Message>
    </>
  );
  const rows = all(".pui-message");
  expect(rows[0]!.querySelector(".pui-avatar")).not.toBeNull();
  expect(rows[0]!.querySelector(".pui-message-name")!.textContent).toBe("Дарья Титова");
  expect(rows[0]!.querySelector(".pui-message-time")!.textContent).toBe("10:42");
  expect(rows[0]!.querySelector(".pui-message-body")!.textContent).toBe("Привет");
  expect(rows[0]!.querySelector(".pui-badge")).toBeNull();
  expect(rows[1]!.querySelector(".pui-avatar")).toBeNull();
  expect(rows[1]!.querySelector(".pui-message-gap")).not.toBeNull();
  expect(rows[1]!.querySelector(".pui-message-gap-time")).toBeNull();
  expect(rows[1]!.querySelector(".pui-message-name")).toBeNull();
  // Время подряд идущего на месте аватара, и его читает диктор
  expect($(".pui-message-gap .pui-message-gap-time", rows[2]!).textContent).toBe("10:43");
  expect($(".pui-message-gap", rows[2]!).hasAttribute("aria-hidden")).toBe(false);
  expect(rows[3]!.querySelector(".pui-avatar")).not.toBeNull();
  expect(rows[3]!.querySelector(".pui-message-body")!.textContent).toBe("Ответ");
  // Метка «Бот» между именем и временем
  expect([...$(".pui-message-head", rows[4]!).children].map((child) => child.className)).toEqual(["pui-message-name", "pui-badge pui-badge-gray", "pui-message-time"]);
  expect($(".pui-badge", rows[4]!).textContent).toBe("Бот");
  // Значок без имени: строка со временем над текстом
  expect($(".pui-message-head", rows[5]!).textContent).toBe("10:46");
  expect(all(".pui-message-note")).toHaveLength(0);
});

test("Message: автор в сети, точка на аватаре", async () => {
  await show(
    <>
      <Message name="Дарья Титова" presence="online">Привет</Message>
      <Message name="Игорь Смирнов" presence="away">Ответ</Message>
      <Message icon="bot" presence="online">Без имени</Message>
    </>
  );
  const rows = all(".pui-message");
  expect($(".pui-avatar", rows[0]!).dataset.presence).toBe("online");
  expect($(".pui-avatar", rows[1]!).dataset.presence).toBe("away");
  // Только с именем: у значка без автора точки нет
  expect($(".pui-avatar", rows[2]!).hasAttribute("data-presence")).toBe(false);
  // Аватар с именем скрыт от диктора, поэтому «в сети» он читает после имени, как у Person
  expect($(".pui-avatar", rows[0]!).getAttribute("aria-hidden")).toBe("true");
  expect($(".pui-message-head", rows[0]!).textContent).toContain("Дарья Титова, в сети");
  expect($(".pui-message-head", rows[1]!).textContent).toContain("Игорь Смирнов, нет на месте");
  expect($(".pui-message-head > .pui-hidden", rows[0]!).textContent).toBe(", в сети");
  expect(rows[2]!.querySelector(".pui-hidden")).toBeNull();
});

test("Message: часы через 4 секунды, треугольник открывает меню повтора и удаления", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await show(
      <>
        <Message name="Дарья Титова" time="10:44" state="sending">С именем</Message>
        <Message time="10:45" state="sending">Без имени</Message>
      </>
    );
    const [named, plain] = all(".pui-message");
    expect(named!.getAttribute("data-status")).toBe("sending");
    expect(all(".pui-message-status")).toHaveLength(0);
    await act(async () => void vi.advanceTimersByTime(3900));
    expect(all(".pui-message-status")).toHaveLength(0);
    await act(async () => void vi.advanceTimersByTime(200));
    expect($('.pui-message-head > [aria-label="Отправляется"]', named!).querySelector("svg.pui-message-clock")).not.toBeNull();
    expect($('.pui-message-gap > [aria-label="Отправляется"]', plain!).getAttribute("role")).toBe("img");
  } finally {
    vi.useRealTimers();
  }
  const onRetry = vi.fn();
  const onDelete = vi.fn();
  // Новое сообщение, а не прежнее с другим статусом: у прежнего тело уже в документе, и ошибка порядка ссылок не видна
  await show(null);
  await show(<Message name="Дарья Титова" time="10:44" state="failed" onRetry={onRetry} onDelete={onDelete}>Текст</Message>);
  const failed = $<HTMLButtonElement>('.pui-message-head > button.pui-message-failed');
  expect(failed.getAttribute("aria-label")).toBe("Сообщение не отправлено. Попробуйте повторить отправку");
  // Пункт копирования есть с первой отрисовки: меню открывается одним нажатием без указателя, строка с треугольником не
  // перерисовывается, и пункт, найденный только при следующей отрисовке, не появился бы, как было в браузере
  await act(async () => void failed.click());
  await act(() => new Promise((done) => setTimeout(done, 60)));
  expect(all('[role="menuitem"]', document).map((item) => item.textContent)).toContain("Скопировать текст");
  await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await act(() => new Promise((done) => setTimeout(done, 200)));
  const open = async () => {
    await act(async () => {
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
        failed.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" } as PointerEventInit));
    });
    await act(() => new Promise((done) => setTimeout(done, 60)));
  };
  await open();
  // Меню справа от треугольника, шириной 236, «Скопировать текст», когда в сообщении есть текст
  const items = all('[role="menuitem"]', document);
  expect(items.map((item) => item.textContent)).toEqual(["Повторить отправку", "Скопировать текст", "Удалить сообщение"]);
  const menu = $(".pui-menu", document);
  expect(menu.classList.contains("pui-message-menu")).toBe(true);
  expect(menu.getAttribute("data-side")).toBe("right");
  await click(items[0]!);
  expect(onRetry).toHaveBeenCalledTimes(1);
  await act(() => new Promise((done) => setTimeout(done, 200)));
  await open();
  await click(all('[role="menuitem"]', document)[2]!);
  expect(onDelete).toHaveBeenCalledTimes(1);
  await act(() => new Promise((done) => setTimeout(done, 200)));
  // Без текста (одни картинки) копировать нечего: пункта нет
  await show(<Message name="Дарья Титова" time="10:44" state="failed" onRetry={onRetry} onDelete={onDelete}><span /></Message>);
  const bare = $<HTMLButtonElement>('.pui-message-head > button.pui-message-failed');
  await act(async () => {
    bare.focus();
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      bare.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" } as PointerEventInit));
  });
  await act(() => new Promise((done) => setTimeout(done, 60)));
  expect(all('[role="menuitem"]', document).map((item) => item.textContent)).toEqual(["Повторить отправку", "Удалить сообщение"]);
  await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await act(() => new Promise((done) => setTimeout(done, 200)));
  // Без обработчиков треугольник только показывает, что не ушло
  await show(<Message state="failed">Текст</Message>);
  expect(all("button", el)).toHaveLength(0);
  expect($('.pui-message-gap > [role="img"][aria-label="Не отправлено"]').querySelector("svg")).not.toBeNull();
  expect(all(".pui-message-note")).toHaveLength(0);
});

test("Bubble и MessageDivider: тон, дата в потоке, граница непрочитанных разделителем с именем, класс и id", async () => {
  await show(
    <>
      <Bubble variant="plain" className="a" id="b">текст</Bubble>
      <MessageDivider>Сегодня</MessageDivider>
      <MessageDivider tone="primary">Новые сообщения</MessageDivider>
    </>
  );
  expect($("#b").className).toBe("pui-bubble pui-bubble-plain a");
  expect(all(".pui-marker").map((line) => line.textContent)).toEqual(["Сегодня", "Новые сообщения"]);
  expect(all('[role="separator"]').map((line) => line.getAttribute("aria-label"))).toEqual(["Новые сообщения"]);
  expect(all(".pui-marker")[0]!.hasAttribute("role")).toBe(false);
  expect(all(".pui-marker")[1]!.classList.contains("pui-marker-primary")).toBe(true);
});

test("Attachment: кнопка открывает, ссылка рендерится через render, без действия просто подпись, крестик убирает", async () => {
  const onOpen = vi.fn();
  const onRemove = vi.fn();
  await show(<Attachment name="Договор.pdf" size="2,4 МБ" onOpen={onOpen} onRemove={onRemove} />);
  expect($(".pui-attachment-name").textContent).toBe("Договор.pdf");
  expect($(".pui-attachment-size").textContent).toBe("2,4 МБ");
  await click($("button.pui-attachment-open"));
  expect(onOpen).toHaveBeenCalledTimes(1);
  await click($('button[aria-label="Убрать Договор.pdf"]'));
  expect(onRemove).toHaveBeenCalledTimes(1);
  await show(<Attachment name="Смета.xlsx" render={<a href="https://example.com/x" />} />);
  expect($("a.pui-attachment-open").getAttribute("href")).toBe("https://example.com/x");
  await show(<Attachment name="Фото.png" />);
  expect(el.querySelector("button")).toBeNull();
  expect($("span.pui-attachment-open").textContent).toBe("Фото.png");
});

test("Attachment: цвет и значок плитки по расширению; свои значки Пачки у PDF, TXT, RTF и MD", async () => {
  const tile = async (name: string, extra: { icon?: "file"; color?: string } = {}) => {
    await show(<Attachment key={name} name={name} {...extra} />);
    const place = $(".pui-attachment-icon");
    const svg = $("svg", place);
    return { color: place.style.getPropertyValue("--pui-own"), box: svg.getAttribute("viewBox"), paths: svg.querySelectorAll("path").length, d: svg.querySelector("path")!.getAttribute("d") };
  };
  const lucide = (name: string) => tile(name).then(({ color, box }) => [color, box]);
  expect(await lucide("Отчёт.DOCX")).toEqual(["#459AEE", "0 0 24 24"]);
  expect(await lucide("Смета.xlsx")).toEqual(["#4CAF50", "0 0 24 24"]);
  expect(await lucide("План.pptx")).toEqual(["#FB8C00", "0 0 24 24"]);
  expect(await lucide("Фото.jpeg")).toEqual(["#A330DD", "0 0 24 24"]);
  expect(await lucide("Ролик.mov")).toEqual(["#346EDB", "0 0 24 24"]);
  expect(await lucide("Запись.mp3")).toEqual(["#F2CC01", "0 0 24 24"]);
  expect(await lucide("Выгрузка.csv")).toEqual(["#9FD240", "0 0 24 24"]);
  expect(await lucide("Архив.zip")).toEqual(["#BC805A", "0 0 24 24"]);
  expect(await lucide("Установщик.msi")).toEqual(["#424242", "0 0 24 24"]);
  expect(await lucide("Страница.html")).toEqual(["#E44D26", "0 0 24 24"]);
  expect(await lucide("app.js")).toEqual(["#00C3B0", "0 0 24 24"]);
  // Чего нет в таблице расширений, серое с листом: svg, heic, ts, odt, без расширения
  for (const name of ["Схема.svg", "Фото.heic", "index.ts", "Текст.odt", "README"]) expect(await lucide(name)).toEqual(["#BDBDBD", "0 0 24 24"]);
  // Значки PDF, TXT, RTF и MD залиты на поле 20
  const pdf = await tile("Договор.pdf");
  expect([pdf.color, pdf.box, pdf.paths]).toEqual(["#D64A3B", "0 0 20 20", 3]);
  expect((await tile("Заметки.txt")).color).toBe("#78909C");
  expect([(await tile("Письмо.rtf")).color, (await tile("Письмо.rtf")).paths]).toEqual(["#78909C", 5]);
  expect([(await tile("README.md")).color, (await tile("README.md")).box]).toEqual(["#7E57C2", "0 0 20 20"]);
  expect($(".pui-attachment-icon svg").getAttribute("fill")).toBe("currentColor");
  // Свой значок и цвет важнее типа
  const own = await tile("Договор.pdf", { icon: "file", color: "#123456" });
  expect([own.color, own.box]).toEqual(["#123456", "0 0 24 24"]);
});

test("Attachment: уменьшенная картинка в плитке при любом названии, у видео значок воспроизведения, сломанная возвращает значок типа", async () => {
  await show(<Attachment key="photo" name="Фото.jpg" thumbnail="/_files/thumb.jpg" />);
  const img = $<HTMLImageElement>(".pui-attachment-icon > img");
  expect($(".pui-attachment-icon").classList.contains("pui-attachment-thumb")).toBe(true);
  expect(img.getAttribute("src")).toBe("/_files/thumb.jpg");
  expect(img.getAttribute("alt")).toBe("");
  // Проявляется после загрузки
  expect(img.hasAttribute("data-loaded")).toBe(false);
  await act(async () => void img.dispatchEvent(new Event("load")));
  expect(img.hasAttribute("data-loaded")).toBe(true);
  expect(el.querySelector(".pui-attachment-play")).toBeNull();
  await act(async () => void img.dispatchEvent(new Event("error")));
  expect(el.querySelector(".pui-attachment-icon > img")).toBeNull();
  expect($(".pui-attachment-icon").style.getPropertyValue("--pui-own")).toBe("#A330DD");
  await show(<Attachment key="video" name="Ролик.mp4" thumbnail="/_files/video.jpg" />);
  expect($(".pui-attachment-play svg").getAttribute("fill")).toBe("currentColor");
  // Название без расширения картинку не прячет
  await show(<Attachment key="doc" name="Фото техники" thumbnail="/_files/doc.jpg" />);
  expect($<HTMLImageElement>(".pui-attachment-icon > img").getAttribute("src")).toBe("/_files/doc.jpg");
});

test("Attachment: обрезанное название целиком в подсказке под указателем, необрезанное без подсказки; крестик обычного размера", async () => {
  vi.useFakeTimers();
  try {
    await show(<Attachment name="Очень длинное название договора поставки.pdf" onOpen={() => {}} onRemove={() => {}} />);
    const name = $(".pui-attachment-name");
    expect($('button[aria-label^="Убрать"]').className).toContain("pui-icon-button-md");
    Object.defineProperty(name, "scrollWidth", { configurable: true, value: 400 });
    Object.defineProperty(name, "clientWidth", { configurable: true, value: 200 });
    const over = (target: Element) => act(async () => void target.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })));
    await over($(".pui-attachment-open"));
    await act(async () => void vi.advanceTimersByTime(400));
    expect(document.querySelector(".pui-tip")?.textContent).toBe("Очень длинное название договора поставки.pdf");
    expect(document.querySelector(".pui-tip")?.getAttribute("aria-hidden")).toBe("true");
    await act(async () => void $(".pui-attachment-open").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" })));
    expect(document.querySelector(".pui-tip")).toBeNull();
    await show(<Attachment key="short" name="Акт.pdf" onOpen={() => {}} />);
    await over($(".pui-attachment-open"));
    await act(async () => void vi.advanceTimersByTime(400));
    expect(document.querySelector(".pui-tip")).toBeNull();
    expect($(".pui-attachment").getAttribute("title")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("MessageList: лента с именем и live, высота, кнопка «К последним» появляется, когда ушли вверх, и возвращает вниз", async () => {
  await show(
    <MessageList ariaLabel="Переписка" height={200}>
      <Message>Раз</Message>
    </MessageList>
  );
  const box = $(".pui-scroller-box");
  expect(box.getAttribute("role")).toBe("log");
  expect(box.getAttribute("aria-label")).toBe("Переписка");
  expect(box.style.height).toBe("200px");
  // Поля у обёртки, прижатой книзу
  expect($(".pui-scroller-box > .pui-scroller-content > .pui-message").textContent).toBe("Раз");
  // Кнопка есть всегда, чтобы выезжать и уезжать, но пока внизу, её не нажать и не услышать
  const down = $(".pui-scroller-down");
  expect(down.hasAttribute("data-away")).toBe(false);
  expect(down.hasAttribute("inert")).toBe(true);
  Object.defineProperty(box, "scrollHeight", { configurable: true, value: 1000 });
  Object.defineProperty(box, "clientHeight", { configurable: true, value: 200 });
  box.scrollTop = 100;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  expect(down.hasAttribute("data-away")).toBe(true);
  expect(down.hasAttribute("inert")).toBe(false);
  expect(down.getAttribute("aria-label")).toBe("К последним");
  // Обычный шеврон вниз: chevron-right, повёрнутый стилем
  expect(readFileSync("src/ui/css/78-chat.css", "utf8")).toContain(".pui-scroller-down .pui-icon { rotate: 90deg; }");
  box.scrollTo = vi.fn() as never;
  down.focus();
  await click(down);
  expect(box.scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "smooth" });
  // Фокус с кнопки, которая сейчас уедет, переходит на ленту
  expect(document.activeElement).toBe(box);
  box.scrollTop = 800;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  expect(down.hasAttribute("data-away")).toBe(false);
  expect(down.hasAttribute("inert")).toBe(true);
});

test("MessageList: onReachTop зовут у верхнего края один раз, пока не завершится", async () => {
  let finish!: () => void;
  const onReachTop = vi.fn(() => new Promise<void>((done) => (finish = done)));
  await show(
    <MessageList ariaLabel="Переписка" onReachTop={onReachTop}>
      <Message>Раз</Message>
    </MessageList>
  );
  const box = $(".pui-scroller-box");
  box.scrollTop = 0;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  expect(onReachTop).toHaveBeenCalledTimes(1);
  await act(async () => finish());
});

test("MessageList: содержимое выросло после отрисовки, лента держит низ, пока сотрудник внизу", async () => {
  let resized: (() => void) | undefined;
  const observed: Element[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(target: Element) {
        observed.push(target);
      }
      disconnect() {}
    }
  );
  try {
    await show(
      <MessageList ariaLabel="Переписка" height={200}>
        <Message>Раз</Message>
      </MessageList>
    );
    const box = $(".pui-scroller-box");
    expect(observed).toEqual([box, $(".pui-scroller-content")]);
    Object.defineProperty(box, "scrollHeight", { configurable: true, value: 1000 });
    Object.defineProperty(box, "clientHeight", { configurable: true, value: 200 });
    box.scrollTop = 0;
    resized!();
    expect(box.scrollTop).toBe(1000);
    box.scrollTop = 100;
    await act(async () => void box.dispatchEvent(new Event("scroll")));
    Object.defineProperty(box, "scrollHeight", { configurable: true, value: 1400 });
    resized!();
    expect(box.scrollTop).toBe(100);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("MessageList: height=\"fill\" без своей высоты занимает место экрана", async () => {
  await show(
    <MessageList ariaLabel="Переписка" height="fill">
      <Message>Раз</Message>
    </MessageList>
  );
  expect($(".pui-scroller").classList.contains("pui-scroller-fill")).toBe(true);
  expect($(".pui-scroller-box").style.height).toBe("");
});

test("MessageList: дни группами, плашка даты в начале своего дня, массивы и фрагменты без повторных ключей", async () => {
  await show(
    <MessageList ariaLabel="Переписка">
      <Message>до</Message>
      <MessageDivider>Вчера</MessageDivider>
      <Message>a</Message>
      {[<Message key="b">b</Message>]}
      <MessageDivider tone="primary">Новые</MessageDivider>
      <>
        <MessageDivider>Сегодня</MessageDivider>
        <Message>c</Message>
      </>
    </MessageList>
  );
  const content = $(".pui-scroller-content");
  const [first, yesterday, today] = [...content.children] as HTMLElement[];
  expect(content.children).toHaveLength(3);
  expect(first!.className).toBe("pui-message");
  expect(first!.textContent).toBe("до");
  expect(yesterday!.className).toBe("pui-scroller-day");
  expect([...yesterday!.children].map((child) => child.textContent)).toEqual(["Вчера", "a", "b", "Новые"]);
  expect(today!.className).toBe("pui-scroller-day");
  expect([...today!.children].map((child) => child.textContent)).toEqual(["Сегодня", "c"]);
  expect(yesterday!.firstElementChild!.classList.contains("pui-marker")).toBe(true);
  expect(today!.firstElementChild!.classList.contains("pui-marker")).toBe(true);
});

test("Gallery: одна картинка размером как в Пачке, пока грузится подложка с кружком", async () => {
  await show(<Gallery images={[{ src: "/a.jpg", alt: "Офис", width: 800, height: 600 }]} />);
  let img = $<HTMLImageElement>(".pui-gallery-one > img");
  expect(img.style.width).toBe("378px");
  expect(img.getAttribute("style")).toMatch(/aspect-ratio: 1\.333/);
  expect(img.getAttribute("alt")).toBe("");
  expect($("button.pui-gallery-one").getAttribute("aria-label")).toBe("Открыть фото Офис");
  expect(img.getAttribute("loading")).toBe("lazy");
  expect($(".pui-gallery").hasAttribute("role")).toBe(false);
  await show(<Gallery images={[{ src: "/b.jpg", alt: "Высокая", width: 300, height: 1000 }]} />);
  expect($<HTMLImageElement>(".pui-gallery-one > img").style.width).toBe("113.4px");
  await show(<Gallery images={[{ src: "/c.jpg", alt: "Без размера" }]} />);
  img = $<HTMLImageElement>(".pui-gallery-one > img");
  expect(img.style.width).toBe("197px");
  expect($(".pui-gallery-one .pui-spinner")).toBeTruthy();
  expect($(".pui-gallery-one").hasAttribute("data-loaded")).toBe(false);
  Object.defineProperty(img, "naturalWidth", { configurable: true, value: 100 });
  Object.defineProperty(img, "naturalHeight", { configurable: true, value: 50 });
  await act(async () => void img.dispatchEvent(new Event("load")));
  expect(img.style.width).toBe("100px");
  expect(img.getAttribute("style")).toContain("aspect-ratio: 2");
  expect(el.querySelector(".pui-gallery-one .pui-spinner")).toBeNull();
  expect($(".pui-gallery-one").hasAttribute("data-loaded")).toBe(true);
});

test("Gallery: сетка, ширина плитки по форме картинки, как в Пачке, группа с именем", async () => {
  const image = (width: number, height: number) => ({ src: `/${width}x${height}.jpg`, alt: `${width}×${height}`, width, height });
  await show(<Gallery images={[image(50, 100), image(100, 100), image(200, 100), image(75, 100), image(110, 100), image(600, 100)]} />);
  const group = $(".pui-gallery");
  expect(group.getAttribute("role")).toBe("group");
  expect(group.getAttribute("aria-label")).toBe("Картинки");
  const tiles = all(".pui-gallery-grid > .pui-gallery-item");
  expect(tiles.map((tile) => tile.style.getPropertyValue("--pui-span-sm"))).toEqual(["2", "3", "4", "3", "4", "4"]);
  expect(tiles.map((tile) => tile.style.getPropertyValue("--pui-span-xl"))).toEqual(["3", "5", "7", "4", "6", "7"]);
  expect(tiles.map((tile) => tile.getAttribute("data-fit"))).toEqual([null, null, null, null, null, "contain"]);
  await show(<Gallery ariaLabel="Фото переговорной" images={[{ src: "/a.jpg", alt: "a" }, { src: "/b.jpg", alt: "b" }]} />);
  expect($(".pui-gallery").getAttribute("aria-label")).toBe("Фото переговорной");
  expect(all(".pui-gallery-item").map((tile) => tile.style.getPropertyValue("--pui-span-xl"))).toEqual(["5", "5"]);
});

test("Gallery: onOpen открывает картинку по номеру, отказ уведомлением, без обработчика открывает просмотр, сломанная со значком, пусто ничего", async () => {
  const onOpen = vi.fn();
  await show(<Gallery images={[{ src: "/a.jpg", alt: "Переговорная" }, { src: "/b.jpg", alt: "План офиса" }]} onOpen={onOpen} />);
  const buttons = all("button.pui-gallery-item");
  expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual(["Открыть фото Переговорная", "Открыть фото План офиса"]);
  expect($("img", buttons[1]!).getAttribute("alt")).toBe("");
  await click(buttons[1]!);
  expect(onOpen).toHaveBeenCalledWith(1);
  await show(<Gallery images={[{ src: "/a.jpg", alt: "Переговорная" }]} onOpen={() => Promise.reject(new Error("Не открылось"))} />);
  await click($("button.pui-gallery-item"));
  await act(() => new Promise((done) => setTimeout(done, 10)));
  expect(document.querySelectorAll(".pui-toast")).toHaveLength(1);
  await show(<Gallery images={[{ src: "/a.jpg", alt: "Переговорная" }]} />);
  await act(async () => void $("img").dispatchEvent(new Event("error")));
  expect(el.querySelector(".pui-gallery-item .pui-spinner")).toBeNull();
  expect($(".pui-gallery-item svg.pui-icon")).toBeTruthy();
  await show(<Gallery images={[]} />);
  expect(el.innerHTML).toBe("");
});

test("Gallery без onOpen открывает Lightbox с нажатой картинки: стрелки до краёв, увеличение вдвое, скачать, крестик", async () => {
  const onDownload = vi.fn();
  const images = ["Офис", "План", "Команда"].map((alt, index) => ({ src: `/${index}.jpg`, alt }));
  await show(<Gallery images={images} onDownload={onDownload} />);
  expect(document.querySelector(".pui-lightbox")).toBeNull();
  await click(all("button.pui-gallery-item")[1]!);
  const box = () => document.querySelector<HTMLElement>(".pui-lightbox")!;
  const button = (name: string) => box().querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
  const picture = () => box().querySelector<HTMLImageElement>(".pui-lightbox-image")!;
  const key = (value: string) => act(async () => void box().dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true })));
  expect(picture().getAttribute("src")).toBe("/1.jpg");
  expect(box().querySelector(".pui-lightbox-name")!.textContent).toBe("План");
  await click(button("Скачать")!);
  expect(onDownload).toHaveBeenCalledWith(1);
  await click(button("Увеличить")!);
  expect(picture().style.scale).toBe("2");
  await click(button("Увеличить")!);
  expect(picture().style.scale).toBe("4");
  expect(button("Увеличить")!.disabled).toBe(true);
  // Следующая картинка открывается своим размером
  await key("ArrowRight");
  expect(picture().getAttribute("src")).toBe("/2.jpg");
  expect(picture().style.scale).toBe("1");
  expect(button("Дальше по файлам")).toBeNull();
  await key("ArrowRight");
  expect(picture().getAttribute("src")).toBe("/2.jpg");
  await click(button("Назад по файлам")!);
  await key("ArrowLeft");
  expect(picture().getAttribute("src")).toBe("/0.jpg");
  expect(button("Назад по файлам")).toBeNull();
  await key("-");
  expect(picture().style.scale).toBe("0.5");
  await key("0");
  expect(picture().style.scale).toBe("1");
  await act(async () => void picture().dispatchEvent(new Event("error")));
  expect(box().textContent).toContain("Не удалось открыть картинку");
  await click(button("Закрыть")!);
  expect(document.querySelector(".pui-lightbox")).toBeNull();
});

test("Lightbox поверх Dialog: Esc и нажатие по пелене закрывают только его", async () => {
  const onClose = vi.fn();
  await show(
    <Dialog title="Фото" onClose={onClose}>
      <Gallery images={[{ src: "/a.jpg", alt: "Офис" }]} />
    </Dialog>,
  );
  const box = () => document.querySelector<HTMLElement>(".pui-lightbox");
  const open = () => click(document.querySelector<HTMLButtonElement>("button.pui-gallery-item")!);
  await open();
  await act(async () => void box()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(box()).toBeNull();
  await open();
  await click(box()!.querySelector<HTMLElement>(".pui-lightbox-stage")!);
  expect(box()).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

test("Lightbox: нажатия и клавиши в просмотре не доходят до того, что вокруг Gallery, Esc закрывает", async () => {
  const parentClick = vi.fn();
  const parentKey = vi.fn();
  await show(
    <div onClick={parentClick} onKeyDown={parentKey}>
      <Gallery images={[{ src: "/a.jpg", alt: "Офис" }, { src: "/b.jpg", alt: "План" }]} />
    </div>,
  );
  await click(all("button.pui-gallery-item")[0]!);
  parentClick.mockClear();
  const box = () => document.querySelector<HTMLElement>(".pui-lightbox");
  await click(box()!.querySelector<HTMLButtonElement>('button[aria-label="Увеличить"]')!);
  await act(async () => void box()!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
  expect(box()!.querySelector(".pui-lightbox-name")!.textContent).toBe("План");
  await click(box()!.querySelector<HTMLButtonElement>('button[aria-label="Закрыть"]')!);
  expect(box()).toBeNull();
  expect(parentClick).not.toHaveBeenCalled();
  expect(parentKey).not.toHaveBeenCalled();
});

test("Lightbox: картинка не открылась, кнопка «Скачать файл» скачивает и не закрывает просмотр", async () => {
  const onDownload = vi.fn();
  const onClose = vi.fn();
  await show(<Lightbox files={[{ src: "/x.jpg", name: "Схема.jpg" }]} onClose={onClose} onDownload={onDownload} />);
  const box = () => document.querySelector<HTMLElement>(".pui-lightbox")!;
  await act(async () => void box().querySelector(".pui-lightbox-image")!.dispatchEvent(new Event("error")));
  const save = [...box().querySelectorAll("button")].find((b) => b.textContent?.includes("Скачать файл"))!;
  await act(async () => void save.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })));
  await click(save);
  expect(onDownload).toHaveBeenCalledWith(0);
  expect(onClose).not.toHaveBeenCalled();
  // Нажатие мимо плашки по-прежнему закрывает
  await click(box().querySelector<HTMLElement>(".pui-lightbox-stage")!);
  expect(onClose).toHaveBeenCalled();
});

test("Lightbox: документ HTML знает тему Пачки, на телефоне стрелка «Дальше» без пустого места перед ней, название в строку с крестиком", () => {
  expect(withTheme("<!doctype html><html lang=ru><body>x</body></html>", true)).toBe('<!doctype html><html data-pachca-theme="dark" lang=ru><body>x</body></html>');
  expect(withTheme("<h1>Без html</h1>", false)).toBe("<h1>Без html</h1>");
  const css = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(css).toContain('.pui-lightbox-frame[data-dark] { background: var(--pui-background); color-scheme: dark; }');
  expect(css).toContain('.pui-lightbox-stage:not([data-kind="image"]) ~ .pui-lightbox-next { right: auto; left: max(16px, env(safe-area-inset-left)); }');
  expect(css).toContain('.pui-lightbox-stage:not([data-kind="image"]) ~ .pui-lightbox-prev ~ .pui-lightbox-next { left: calc(max(16px, env(safe-area-inset-left)) + 48px); }');
  // В узком окне название слева на одной линии с крестиком
  expect(css).toContain(".pui-lightbox-name { top: max(16px, env(safe-area-inset-top)); left: max(16px, env(safe-area-inset-left));");
  expect(css).toContain(".pui-lightbox .pui-lightbox-close { position: absolute; top: max(16px, env(safe-area-inset-top));");
});

test("Lightbox: чем показать, решает расширение, остальное предлагает скачать", async () => {
  const bodies: Record<string, string> = { "/r": "<h1>Отчёт</h1><script>x()</script>", "/m": "# Итоги", "/j": '{"a":1}', "/v": "video", "/big": "x".repeat(1024 * 1024 + 1) };
  vi.stubGlobal("fetch", vi.fn(async (src: string) => (src in bodies ? new Response(bodies[src]) : new Response("", { status: 404 }))));
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => `blob:${(blob as Blob).type}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const onDownload = vi.fn();
  const files = [
    { src: "/r", name: "Отчёт.html" },
    { src: "/m", name: "Итоги.md" },
    { src: "/j", name: "data.json" },
    { src: "/v", name: "Ролик.mov" },
    { src: "/d", name: "Договор.docx" },
    { src: "/big", name: "app.log" },
    { src: "/none", name: "нет.txt" },
  ];
  await show(<Lightbox files={files} onClose={() => {}} onDownload={onDownload} />);
  const box = () => document.querySelector<HTMLElement>(".pui-lightbox")!;
  const settle = () => act(() => new Promise((done) => setTimeout(done, 20)));
  const next = async () => {
    await click(box().querySelector<HTMLButtonElement>('button[aria-label="Дальше по файлам"]')!);
    await settle();
  };
  const stage = () => box().querySelector<HTMLElement>(".pui-lightbox-stage")!;
  await settle();
  // HTML в рамке без прав: скрипты документа не запускаются
  const frame = box().querySelector("iframe")!;
  expect(frame.getAttribute("sandbox")).toBe("");
  expect(frame.getAttribute("srcdoc")).toContain("<h1>Отчёт</h1>");
  expect(box().querySelector('button[aria-label="Увеличить"]')).toBeNull();
  await next();
  expect(stage().querySelector(".pui-lightbox-sheet h1, .pui-lightbox-sheet h2, .pui-lightbox-sheet h3")?.textContent ?? stage().textContent).toContain("Итоги");
  await next();
  expect(stage().querySelector("code")!.textContent).toContain('"a": 1');
  await next();
  expect(box().querySelector("video")!.getAttribute("src")).toBe("blob:video/quicktime");
  await next();
  expect(stage().textContent).toContain("Этот файл без превью");
  await click([...stage().querySelectorAll("button")].find((b) => b.textContent?.includes("Скачать файл"))!);
  expect(onDownload).toHaveBeenCalledWith(4);
  await next();
  expect(stage().textContent).toContain("Файл слишком большой для просмотра");
  await next();
  expect(stage().textContent).toContain("Не удалось открыть файл");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("ActivityLog: шаги с состояниями, раскрыт пока что-то идёт, итог в заголовке, слова для диктора", async () => {
  await show(
    <ActivityLog
      items={[
        { title: "Искал заявки", note: "за неделю: 14", state: "done" },
        { title: "Считаю итоги", state: "current" },
        { title: "Отправил письмо", state: "failed" },
      ]}
    />
  );
  expect($(".pui-collapsible-title").textContent).toBe("Ход работы");
  expect($(".pui-collapsible-summary").textContent).toContain("идёт");
  expect($("details").hasAttribute("open")).toBe(true);
  expect(all(".pui-trace-step").map((step) => step.className)).toEqual(["pui-trace-step pui-trace-done", "pui-trace-step pui-trace-current", "pui-trace-step pui-trace-failed"]);
  expect($(".pui-trace-detail").textContent).toBe("за неделю: 14");
  expect(all(".pui-trace-title").map((title) => title.textContent)).toEqual(["Искал заявки — готово", "Считаю итоги — идёт", "Отправил письмо — не получилось"]);
  expect(el.querySelector(".pui-spinner")).not.toBeNull();
  await show(<ActivityLog key="b" title="Что сделано" items={[{ title: "Раз", state: "done" }, { title: "Два", state: "done" }]} />);
  expect($(".pui-collapsible-summary").textContent).toContain("шагов: 2");
  expect($("details").hasAttribute("open")).toBe(false);
  await show(<ActivityLog key="c" items={[{ title: "Раз", state: "failed" }]} defaultOpen />);
  expect($(".pui-collapsible-summary").textContent).toContain("ошибок: 1");
  expect($("details").hasAttribute("open")).toBe(true);
});

function Ask({ onSubmit }: { onSubmit: () => void }) {
  const [answers, setAnswers] = useState<Record<string, readonly string[]>>({});
  return (
    <Questionnaire
      questions={[
        { id: "period", title: "За какой период?", options: { week: "Неделя", month: "Месяц" } },
        { id: "dept", title: "Какие отделы?", options: [{ value: "a", label: "Продажи" }, { value: "b", label: "Закупки" }], multiple: true },
      ]}
      answers={answers}
      onAnswersChange={setAnswers}
      onSubmit={onSubmit}
    />
  );
}

test("Questionnaire: переключатель на один ответ, флажки на несколько, отправка закрыта, пока нет ответов на все", async () => {
  const onSubmit = vi.fn();
  await show(<Ask onSubmit={onSubmit} />);
  const submit = () => $<HTMLButtonElement>('button[type="submit"]');
  expect(submit().textContent).toBe("Ответить");
  expect(submit().disabled).toBe(true);
  await click(all('input[type="radio"]')[1]!);
  expect(submit().disabled).toBe(true);
  await click(all('input[type="checkbox"]')[0]!);
  await click(all('input[type="checkbox"]')[1]!);
  expect(all('input[type="checkbox"]').map((box) => (box as HTMLInputElement).checked)).toEqual([true, true]);
  expect((all('input[type="radio"]')[1] as HTMLInputElement).checked).toBe(true);
  await click(all('input[type="checkbox"]')[0]!);
  expect(all('input[type="checkbox"]').map((box) => (box as HTMLInputElement).checked)).toEqual([false, true]);
  expect(submit().disabled).toBe(false);
  await act(async () => void submit().click());
  expect(onSubmit).toHaveBeenCalledTimes(1);
  // Флажки идут с тем же шагом, что переключатели
  expect(all(".pui-radios")).toHaveLength(2);
  expect(all('.pui-radios input[type="checkbox"]')).toHaveLength(2);
});

test("MessageList: день, ушедший под верх ленты, помечен прилипшим, лента помечена, пока её листают, и секунду после", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await show(
    <MessageList ariaLabel="Переписка">
      <MessageDivider>Вчера</MessageDivider>
      <Message>a</Message>
      <MessageDivider>Сегодня</MessageDivider>
      <Message>b</Message>
    </MessageList>,
  );
  const box = $(".pui-scroller-box");
  const [yesterday, today] = all(".pui-scroller-day");
  box.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
  yesterday!.getBoundingClientRect = () => ({ top: 40 }) as DOMRect;
  today!.getBoundingClientRect = () => ({ top: 260 }) as DOMRect;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  expect([yesterday!.hasAttribute("data-stuck"), today!.hasAttribute("data-stuck")]).toEqual([true, false]);
  expect(box.hasAttribute("data-scrolling")).toBe(true);
  await act(async () => void vi.advanceTimersByTime(999));
  expect(box.hasAttribute("data-scrolling")).toBe(true);
  await act(async () => void vi.advanceTimersByTime(1));
  expect(box.hasAttribute("data-scrolling")).toBe(false);
  expect(yesterday!.hasAttribute("data-stuck")).toBe(true);
  vi.useRealTimers();
  // Гаснет плашка только в узкой ленте, где она ложится на имя автора. Граница «Новые сообщения» не гаснет
  const css = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(css).toMatch(/@container pui \(max-width: 511\.98px\) \{(?:(?!\n  \}\n)[\s\S])*\.pui-scroller-day\[data-stuck\] > \.pui-marker:not\(\.pui-marker-primary\) \{ visibility: hidden; opacity: 0;/);
  expect(css).toContain(".pui-scroller-box[data-scrolling] .pui-scroller-day[data-stuck] > .pui-marker:not(.pui-marker-primary) { visibility: visible; opacity: 1; transition-delay: 0s; }");
});

test("Gallery и Lightbox в узком окне: нечётная последняя картинка во весь ряд, крестик просмотра слева от кнопки Пачки", () => {
  const css = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(css).toContain(".pui-gallery-grid > .pui-gallery-item:last-child:nth-child(odd) { grid-column: span 2; aspect-ratio: auto; height: calc((100cqw - 8px) / 2); }");
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-lightbox \.pui-lightbox-close \{ top: [^;]+; right: auto; left: max\(20px, env\(safe-area-inset-left\)\); \}/);
  expect(css).toMatch(/:root\[data-pachca-controls\] \.pui-lightbox-name \{ left: calc\(max\(20px, env\(safe-area-inset-left\)\) \+ 36px\); max-width: calc\(100% - max\(20px, env\(safe-area-inset-left\)\) - 36px - var\(--pui-controls-end\)\); \}/);
});

async function write(area: HTMLTextAreaElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (area: HTMLTextAreaElement, init: KeyboardEventInit) => act(async () => void area.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })));

test("MessageInput: Enter и кнопка отправляют текст без пробелов по краям, поле очищается, Shift+Enter переносит строку", async () => {
  const sent: string[] = [];
  await show(<MessageInput onSend={(text) => void sent.push(text)} placeholder="Комментарий к задаче" actions={<IconButton icon="paperclip" label="Прикрепить файл" onClick={() => {}} />} />);
  const area = $<HTMLTextAreaElement>(".pui-message-input > textarea.pui-message-input-text");
  expect(area.getAttribute("aria-label")).toBe("Комментарий к задаче");
  expect(area.placeholder).toBe("Комментарий к задаче");
  expect(area.getAttribute("rows")).toBe("1");
  // Ряд под текстом: слева значки приложения, справа кнопка отправки; без текста она недоступна
  expect([...$(".pui-message-input-bar").children].map((c) => c.className)).toEqual(["pui-message-input-actions", "pui-message-input-send"]);
  expect($(".pui-message-input-actions > .pui-icon-button").getAttribute("aria-label")).toBe("Прикрепить файл");
  const button = $<HTMLButtonElement>(".pui-message-input-send");
  expect(button.getAttribute("aria-label")).toBe("Отправить");
  expect(button.disabled).toBe(true);
  await write(area, "  ");
  expect(button.disabled).toBe(true);
  await press(area, { key: "Enter" });
  expect(sent).toEqual([]);
  await write(area, "  Беру в работу  ");
  expect(button.disabled).toBe(false);
  await press(area, { key: "Enter", shiftKey: true });
  expect(sent).toEqual([]);
  await press(area, { key: "Enter" });
  expect(sent).toEqual(["Беру в работу"]);
  expect(area.value).toBe("");
  await write(area, "Готово");
  await click(button);
  expect(sent).toEqual(["Беру в работу", "Готово"]);
  expect(area.value).toBe("");
  expect(document.activeElement).toBe(area);
});

test("MessageInput: черновик хранит приложение, после отправки приходит пустая строка; недоступное поле не отправляет", async () => {
  const changes: string[] = [];
  const sent: string[] = [];
  function Draft({ disabled }: { disabled?: boolean }) {
    const [text, setText] = useState("Черновик");
    return (
      <MessageInput
        value={text}
        onChange={(next) => {
          changes.push(next);
          setText(next);
        }}
        onSend={(body) => void sent.push(body)}
        disabled={disabled}
      />
    );
  }
  await show(<Draft />);
  const area = $<HTMLTextAreaElement>("textarea");
  expect(area.value).toBe("Черновик");
  await write(area, "Черновик готов");
  await click($(".pui-message-input-send"));
  expect(sent).toEqual(["Черновик готов"]);
  expect(changes).toEqual(["Черновик готов", ""]);
  expect(area.value).toBe("");
  await show(<Draft key="off" disabled />);
  expect($(".pui-message-input").getAttribute("data-disabled")).toBe("true");
  expect($<HTMLTextAreaElement>("textarea").disabled).toBe(true);
  expect($<HTMLButtonElement>(".pui-message-input-send").disabled).toBe(true);
});

test("MessageInput: рамка и размеры поля сообщения Пачки", () => {
  const css = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(css).toContain(".pui-message-input { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--pui-border); border-radius: var(--pui-radius-s); background: var(--pui-card-low); box-shadow: var(--pui-shadow-sm); cursor: text;");
  expect(css).toContain(".pui-message-input:focus-within { border-color: var(--pui-border-elevated); }");
  expect(css).toContain("max-height: 270px; margin: 0; padding: 14px 8px 4px 14px;");
  expect(css).toContain(".pui-message-input-bar { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-height: 40px; padding: 6px 8px 6px 14px; }");
  expect(css).toContain(".pui-message-input-send { display: flex; flex: none; align-items: center; justify-content: center; width: 36px; height: 28px; padding: 0; border: 1px solid transparent; border-radius: var(--pui-radius-xs); background: var(--pachca-primary); color: var(--pachca-primary-fg);");
  expect(css).toContain(".pui-message-input-send:disabled { background: transparent; color: var(--pui-foreground-disabled); cursor: default; }");
  // Значок отправки: контур в пустом поле, залитый с текстом, после отправки улетает за 0,3 секунды
  expect(css).toContain(".pui-message-input-send:enabled .pui-message-input-plane-fill, .pui-message-input-send[data-flying] .pui-message-input-plane-fill { opacity: 1; }");
  expect(css).toContain(".pui-message-input-send[data-flying] .pui-message-input-plane { animation: pui-send-fly 0.3s ease-in forwards; }");
});

test("MessageInput: compact сворачивает пустое поле в одну строку, start ставит аватар автора слева от поля", async () => {
  const sent: string[] = [];
  await show(<MessageInput compact className="reply" placeholder="Ответить" start={<Avatar name="Анна Орлова" size={36} decorative />} actions={<IconButton icon="paperclip" label="Прикрепить файл" onClick={() => {}} />} onSend={(text) => void sent.push(text)} />);
  // С аватаром снаружи стоит ряд: класс приложения у него, рамка поля внутри
  const row = $(".pui-message-input-row.reply");
  expect([...row.children].map((child) => child.className)).toEqual(["pui-message-input-start", "pui-message-input pui-message-input-compact"]);
  expect($(".pui-message-input-start > .pui-avatar")).toBeTruthy();
  const frame = $(".pui-message-input");
  expect(frame.hasAttribute("data-filled")).toBe(false);
  const area = $<HTMLTextAreaElement>("textarea");
  await write(area, "Согласен");
  // С текстом поле раскрыто и без курсора: значки и кнопка под текстом
  expect(frame.getAttribute("data-filled")).toBe("");
  await press(area, { key: "Enter" });
  expect(sent).toEqual(["Согласен"]);
  expect(frame.hasAttribute("data-filled")).toBe(false);

  // Без start ряда нет, класс приложения стоит на рамке
  await show(<MessageInput key="plain" className="reply" onSend={() => {}} />);
  expect(all(".pui-message-input-row")).toHaveLength(0);
  expect($(".pui-message-input").className).toBe("pui-message-input reply");

  const css = readFileSync("src/ui/css/78-chat.css", "utf8");
  expect(css).toContain(".pui-message-input-compact:not(:focus-within, [data-filled]) { flex-direction: row; align-items: center; }");
  expect(css).toContain(".pui-message-input-compact:not(:focus-within, [data-filled]) .pui-message-input-actions { display: none; }");
  expect(css).toContain(".pui-message-input-start { display: flex; flex: none; align-items: center; min-height: 40px; }");
});
