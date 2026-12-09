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

test("Message: чужое с аватаром, именем и временем, своё справа без имени и аватара, подряд идущие с пустым местом", async () => {
  await show(
    <>
      <Message name="Дарья Титова" time="10:42">Привет</Message>
      <Message>Продолжение</Message>
      <Message own time="10:44">Ответ</Message>
      <Message icon="bot" time="10:45">Бот</Message>
    </>
  );
  const rows = all(".pui-message");
  expect(rows[0]!.querySelector(".pui-avatar")).not.toBeNull();
  expect(rows[0]!.querySelector(".pui-message-name")!.textContent).toBe("Дарья Титова");
  expect(rows[0]!.querySelector(".pui-message-note")!.textContent).toBe("10:42");
  expect(rows[0]!.querySelector(".pui-bubble-other")!.textContent).toBe("Привет");
  expect(rows[1]!.querySelector(".pui-avatar")).toBeNull();
  expect(rows[1]!.querySelector(".pui-message-gap")).not.toBeNull();
  expect(rows[1]!.querySelector(".pui-message-name")).toBeNull();
  expect(rows[2]!.classList.contains("pui-message-own")).toBe(true);
  expect(rows[2]!.querySelector(".pui-avatar")).toBeNull();
  expect(rows[2]!.querySelector(".pui-bubble-own")!.textContent).toBe("Ответ");
  expect(rows[3]!.querySelector(".pui-avatar")).not.toBeNull();
});

test("Message: статус отправки и повтор неотправленного", async () => {
  const onRetry = vi.fn();
  await show(<Message own status="sending" time="10:44">Текст</Message>);
  expect($(".pui-message-note").textContent).toBe("Отправляется…");
  expect($(".pui-message").getAttribute("data-status")).toBe("sending");
  await show(<Message own status="failed" onRetry={onRetry}>Текст</Message>);
  expect($(".pui-message-note").textContent).toBe("Не отправлено");
  await click($('button[aria-label="Повторить"]'));
  expect(onRetry).toHaveBeenCalledTimes(1);
  await show(<Message own status="failed">Текст</Message>);
  expect(el.querySelector('button[aria-label="Повторить"]')).toBeNull();
  await show(<Message own>Без времени</Message>);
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
  expect(el.querySelector(".pui-scroller-down")).toBeNull();
  Object.defineProperty(box, "scrollHeight", { configurable: true, value: 1000 });
  Object.defineProperty(box, "clientHeight", { configurable: true, value: 200 });
  box.scrollTop = 100;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  const down = $(".pui-scroller-down");
  expect(down.textContent).toBe("К последним");
  box.scrollTo = vi.fn() as never;
  await click(down);
  expect(box.scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "smooth" });
  box.scrollTop = 800;
  await act(async () => void box.dispatchEvent(new Event("scroll")));
  expect(el.querySelector(".pui-scroller-down")).toBeNull();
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
});
