import assert from "node:assert/strict";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Attachment } from "../src/ui/Attachment.tsx";
import { Bubble } from "../src/ui/Bubble.tsx";
import { Marker } from "../src/ui/Marker.tsx";
import { Message } from "../src/ui/Message.tsx";
import { MessageScroller } from "../src/ui/MessageScroller.tsx";
import { Questionnaire } from "../src/ui/Questionnaire.tsx";
import { Trace } from "../src/ui/Trace.tsx";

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

test("Message: аватар, имя со временем рядом, подряд идущие с пустым местом под аватар", async () => {
  await show(
    <>
      <Message name="Дарья Титова" time="10:42">Привет</Message>
      <Message>Продолжение</Message>
      <Message name="Игорь Смирнов" time="10:44">Ответ</Message>
      <Message icon="bot" time="10:45">Бот</Message>
    </>
  );
  const rows = all(".pui-message");
  expect(rows[0]!.querySelector(".pui-avatar")).not.toBeNull();
  expect(rows[0]!.querySelector(".pui-message-name")!.textContent).toBe("Дарья Титова");
  expect(rows[0]!.querySelector(".pui-message-time")!.textContent).toBe("10:42");
  expect(rows[0]!.querySelector(".pui-message-body")!.textContent).toBe("Привет");
  expect(rows[0]!.querySelector(".pui-message-note")).toBeNull();
  expect(rows[1]!.querySelector(".pui-avatar")).toBeNull();
  expect(rows[1]!.querySelector(".pui-message-gap")).not.toBeNull();
  expect(rows[1]!.querySelector(".pui-message-name")).toBeNull();
  expect(rows[2]!.querySelector(".pui-avatar")).not.toBeNull();
  expect(rows[2]!.querySelector(".pui-message-body")!.textContent).toBe("Ответ");
  expect(rows[3]!.querySelector(".pui-avatar")).not.toBeNull();
});

test("Message: статус отправки и повтор неотправленного", async () => {
  const onRetry = vi.fn();
  await show(<Message status="sending" time="10:44">Текст</Message>);
  expect($(".pui-message-note").textContent).toBe("Отправляется…");
  expect($(".pui-message").getAttribute("data-status")).toBe("sending");
  await show(<Message status="failed" onRetry={onRetry}>Текст</Message>);
  expect($(".pui-message-note").textContent).toBe("Не отправлено");
  await click($('button[aria-label="Повторить"]'));
  expect(onRetry).toHaveBeenCalledTimes(1);
  await show(<Message status="failed">Текст</Message>);
  expect(el.querySelector('button[aria-label="Повторить"]')).toBeNull();
  await show(<Message>Без времени</Message>);
  expect(el.querySelector(".pui-message-note")).toBeNull();
});

test("Bubble и Marker: тон, разделитель, класс и id", async () => {
  await show(
    <>
      <Bubble tone="plain" className="a" id="b">текст</Bubble>
      <Marker>Сегодня</Marker>
      <Marker tone="primary">Новые сообщения</Marker>
    </>
  );
  expect($("#b").className).toBe("pui-bubble pui-bubble-plain a");
  expect(all('[role="separator"]').map((line) => line.textContent)).toEqual(["Сегодня", "Новые сообщения"]);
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

test("Attachment: цвет и значок плитки по расширению, как fileTypeTile веба; свои значки Пачки у PDF, TXT, RTF и MD", async () => {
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
  // Чего нет в таблице веба, серое с листом: svg, heic, ts, odt, без расширения
  for (const name of ["Схема.svg", "Фото.heic", "index.ts", "Текст.odt", "README"]) expect(await lucide(name)).toEqual(["#BDBDBD", "0 0 24 24"]);
  // Значки PDF, TXT, RTF и MD залиты на поле 20, как file-type-*.svg веба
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

test("Attachment: уменьшенная картинка в плитке у картинки и видео, у видео значок воспроизведения, сломанная возвращает значок типа", async () => {
  await show(<Attachment key="photo" name="Фото.jpg" thumbnail="/_files/thumb.jpg" />);
  const img = $<HTMLImageElement>(".pui-attachment-icon > img");
  expect($(".pui-attachment-icon").classList.contains("pui-attachment-thumb")).toBe(true);
  expect(img.getAttribute("src")).toBe("/_files/thumb.jpg");
  expect(img.getAttribute("alt")).toBe("");
  // Проявляется после загрузки, как FileThumbnail веба
  expect(img.hasAttribute("data-loaded")).toBe(false);
  await act(async () => void img.dispatchEvent(new Event("load")));
  expect(img.hasAttribute("data-loaded")).toBe(true);
  expect(el.querySelector(".pui-attachment-play")).toBeNull();
  await act(async () => void img.dispatchEvent(new Event("error")));
  expect(el.querySelector(".pui-attachment-icon > img")).toBeNull();
  expect($(".pui-attachment-icon").style.getPropertyValue("--pui-own")).toBe("#A330DD");
  await show(<Attachment key="video" name="Ролик.mp4" thumbnail="/_files/video.jpg" />);
  expect($(".pui-attachment-play svg").getAttribute("fill")).toBe("currentColor");
  // У документа картинки нет: значок типа
  await show(<Attachment key="doc" name="Договор.pdf" thumbnail="/_files/doc.jpg" />);
  expect(el.querySelector(".pui-attachment-icon > img")).toBeNull();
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

test("MessageScroller: лента с именем и live, высота, кнопка «К последним» появляется, когда ушли вверх, и возвращает вниз", async () => {
  await show(
    <MessageScroller label="Переписка" height={200}>
      <Message>Раз</Message>
    </MessageScroller>
  );
  const box = $(".pui-scroller-box");
  expect(box.getAttribute("role")).toBe("log");
  expect(box.getAttribute("aria-label")).toBe("Переписка");
  expect(box.style.height).toBe("200px");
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

test("MessageScroller: onReachTop зовут у верхнего края один раз, пока не завершится", async () => {
  let finish!: () => void;
  const onReachTop = vi.fn(() => new Promise<void>((done) => (finish = done)));
  await show(
    <MessageScroller label="Переписка" onReachTop={onReachTop}>
      <Message>Раз</Message>
    </MessageScroller>
  );
  const box = $(".pui-scroller-box");
  box.scrollTop = 0;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  expect(onReachTop).toHaveBeenCalledTimes(1);
  await act(async () => finish());
});

test("Trace: шаги с состояниями, раскрыт пока что-то идёт, итог в заголовке, слова для диктора", async () => {
  await show(
    <Trace
      steps={[
        { title: "Искал заявки", detail: "за неделю: 14", state: "done" },
        { title: "Считаю итоги", state: "running" },
        { title: "Отправил письмо", state: "failed" },
      ]}
    />
  );
  expect($(".pui-collapsible-title").textContent).toBe("Ход работы");
  expect($(".pui-collapsible-summary").textContent).toContain("идёт");
  expect($("details").hasAttribute("open")).toBe(true);
  expect(all(".pui-trace-step").map((step) => step.className)).toEqual(["pui-trace-step pui-trace-done", "pui-trace-step pui-trace-running", "pui-trace-step pui-trace-failed"]);
  expect($(".pui-trace-detail").textContent).toBe("за неделю: 14");
  expect(all(".pui-trace-title").map((title) => title.textContent)).toEqual(["Искал заявки — готово", "Считаю итоги — идёт", "Отправил письмо — не получилось"]);
  expect(el.querySelector(".pui-spinner")).not.toBeNull();
  await show(<Trace key="b" title="Что сделано" steps={[{ title: "Раз", state: "done" }, { title: "Два", state: "done" }]} />);
  expect($(".pui-collapsible-summary").textContent).toContain("шагов: 2");
  expect($("details").hasAttribute("open")).toBe(false);
  await show(<Trace key="c" steps={[{ title: "Раз", state: "failed" }]} defaultOpen />);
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
