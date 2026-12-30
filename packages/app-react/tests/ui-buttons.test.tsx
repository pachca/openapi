import { ResultAsync } from "@pachca/app-sdk";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, createRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Button } from "../src/ui/Button.tsx";
import { ButtonGroup } from "../src/ui/ButtonGroup.tsx";
import { Icon } from "../src/ui/Icon.tsx";
import { IconButton } from "../src/ui/IconButton.tsx";
import { Popover } from "../src/ui/Popover.tsx";
import { Avatar } from "../src/ui/Avatar.tsx";
import { Switch } from "../src/ui/Switch.tsx";
import { Segments } from "../src/ui/Segments.tsx";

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
  for (const left of document.querySelectorAll(".pui-tip")) left.remove();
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

/** Правила файла стилей со списком @-блоков вокруг, как в ui-touch. */
function rulesOf(file: string) {
  const css = readFileSync(`src/ui/css/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { selector: string; body: string; around: string[] }[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") {
      const prelude = css.slice(start, i).trim();
      if (prelude.startsWith("@")) {
        stack.push(prelude);
        start = i + 1;
      } else {
        const end = css.indexOf("}", i);
        out.push({ selector: prelude, body: css.slice(i + 1, end).trim(), around: [...stack] });
        i = end;
        start = end + 1;
      }
    } else if (css[i] === "}") {
      stack.pop();
      start = i + 1;
    }
  }
  return out;
}
const base = rulesOf("10-base.css");
const rule = (selector: string, rules = base) => rules.find((one) => one.selector === selector);

test("Button: текст в своём элементе, чтобы в узком месте кончаться многоточием", async () => {
  await show(<Button icon="plus">Добавить участника</Button>);
  expect($(".pui-button > .pui-button-label > .pui-button-text").textContent).toBe("Добавить участника");
  expect($(".pui-button-label > svg + .pui-button-text")).toBeTruthy();
});

test("Button: danger заливает кнопку, строка во всю ширину и ghost без фона", async () => {
  await show(
    <>
      <Button variant="primary" danger>Удалить</Button>
      <Button danger>Сбросить</Button>
      <Button variant="ghost" icon="trash" danger>Удалить бота</Button>
      <Button variant="link" danger>Отозвать</Button>
      <Button>Отменить</Button>
      <Button danger wide>Удалить всё</Button>
      <Button variant="ghost">Скачать</Button>
    </>
  );
  const [primary, secondary, ghost, link, plain, row, quiet] = all("button");
  expect(primary!.className).toContain("pui-button-primary pui-button-danger");
  // Не во всю ширину красная кнопка залита, белой с рамкой и красной подписью в Пачке нет
  expect(secondary!.className).toContain("pui-button-primary pui-button-danger");
  expect(secondary!.classList.contains("pui-wide")).toBe(false);
  // Без фона только во всю ширину
  expect(row!.className).toContain("pui-button-ghost pui-button-danger");
  for (const button of [ghost, row, quiet]) expect(button!.classList.contains("pui-wide")).toBe(true);
  expect(ghost!.className).toContain("pui-button-ghost pui-button-danger");
  // Красной ссылки нет: та же залитая кнопка
  expect(link!.className).toContain("pui-button-primary pui-button-danger");
  for (const button of [primary, secondary, ghost, link]) expect(button!.hasAttribute("danger")).toBe(false);
  expect(plain!.classList.contains("pui-button-danger")).toBe(false);
  // Главная залита красным, у остальных красная подпись
  expect(rule(".pui-button-primary.pui-button-danger")?.body).toBe("background: var(--pui-destructive); color: var(--pui-destructive-foreground);");
  expect(rule(".pui-button-danger:not(.pui-button-primary)")?.body).toBe("color: var(--pui-destructive);");
  const hover = rule(".pui-button-primary.pui-button-danger:hover:not(:disabled)");
  expect(hover?.body).toBe("background: var(--pui-destructive-accent);");
  expect(hover?.around).toContain("@media (hover: hover)");
  expect(rule(".pui-button-primary.pui-button-danger:active:not(:disabled)")?.around).toContain("@media (hover: none)");
  // Недоступная выглядит недоступной: общее правило стоит после красных и с той же силой
  const order = (selector: string) => base.findIndex((one) => one.selector === selector);
  expect(order(".pui-button:disabled")).toBeGreaterThan(order(".pui-button-danger:not(.pui-button-primary)"));
  expect(order(".pui-button:disabled")).toBeGreaterThan(order(".pui-button-primary.pui-button-danger"));
});

test("Button ghost: обычная с отступами 20 и значком в 12, маленькая 32 со значком в 4", () => {
  expect(rule(".pui-button-ghost")?.body).toBe("border-radius: var(--pui-radius-s); color: var(--pui-foreground-primary);");
  expect(rule(".pui-button-ghost:where(:not(.pui-button-sm))")?.body).toBe("padding-inline: 19px;");
  expect(rule(".pui-button-ghost:where(:not(.pui-button-sm)) > .pui-button-label")?.body).toBe("gap: 12px;");
  expect(rule(".pui-button-ghost.pui-button-sm > .pui-button-label")?.body).toBe("gap: 4px;");
  expect(rule(".pui-button-sm")?.body).toBe("min-height: 32px; padding: 0 10px; font-size: 13px; line-height: 16px;");
  const hover = rule(".pui-button-ghost:hover");
  expect(hover?.body).toBe("background: light-dark(var(--pui-accent), var(--pui-button));");
  expect(hover?.around).toContain("@media (hover: hover)");
  expect(rule(".pui-button-ghost:disabled, .pui-button-link:disabled")?.body).toBe("background: transparent;");
});

test("CSS: включённый Switch значком тёмный и без подложки, наведение на группу кнопок", () => {
  expect(rule('.pui-icon-button.pui-switch-icon[aria-pressed="true"]')?.body).toBe("color: var(--pui-foreground);");
  // Столбик черты рядом с подсвеченной частью серый, а не белый
  const column = (state: string) => base.some((one) => one.selector.includes("::before") && one.selector.includes(state) && one.body.includes("1px calc(100% - 12px) no-repeat"));
  expect(column(":hover:enabled:not")).toBe(true);
  expect(column(":active:enabled:not")).toBe(true);
  for (const at of ["@media (hover: hover)", "@media (hover: none)"]) {
    const group = base.filter((one) => one.around.includes(at) && one.selector.startsWith(".pui-button-group:has(> .pui-button) > :is(.pui-button-secondary, .pui-button-ghost, .pui-icon-button)"));
    expect(group.length, at).toBe(1);
  }
  // Два значка в узкой шапке стоят в ряд: сжимаются вкладки, а не кнопки
  const row = rulesOf("20-layout.css").filter((one) => one.around.includes("@container pui (max-width: 700px)") && one.selector.endsWith(" > .pui-page-actions") && one.selector.includes("pui-button-compact"));
  expect(row.map((one) => one.body)).toContain("flex: none; flex-wrap: nowrap;");
});

test.each([
  ["ResultAsync", "Запись занята", (refused: ResultAsync<unknown, unknown>) => refused],
  ["Promise.all из них", "Место занято", (refused: ResultAsync<unknown, unknown>) => Promise.all([ResultAsync.fromSafePromise(Promise.resolve(1)), refused])],
])("Button: %s разблокирует кнопку и показывает отказ приложения", async (_, message, save) => {
  await show(<Button onClick={() => save(ResultAsync.fromPromise(Promise.reject(new Error()), () => ({ code: "busy", message })))}>Записаться</Button>);
  await click($("button"));
  expect($<HTMLButtonElement>("button").disabled).toBe(false);
  expect([...document.querySelectorAll(".pui-toast:not([data-leaving]) p")].map((p) => p.textContent)).toContain(message);
});

test("Switch со значком: кнопка без подписи, aria-pressed, нажатие отдаёт противоположное", async () => {
  const onChange = vi.fn();
  await show(<Switch checked={false} onChange={onChange} icon="bell" label="Уведомления" />);
  const button = $<HTMLButtonElement>("button");
  expect(button.getAttribute("aria-label")).toBe("Уведомления");
  expect(button.textContent).toBe("");
  expect(button.getAttribute("aria-pressed")).toBe("false");
  expect(button.classList.contains("pui-switch-icon")).toBe(true);
  expect(el.querySelector("input")).toBeNull();
  await click(button);
  expect(onChange).toHaveBeenLastCalledWith(true);
  await show(<Switch checked onChange={onChange} icon="bell" label="Уведомления" disabled />);
  expect($("button").getAttribute("aria-pressed")).toBe("true");
  await click($("button"));
  expect(onChange).toHaveBeenCalledTimes(1);
});

test("Switch со значком: ref и имя поля достаются кнопке", async () => {
  const ref = createRef<HTMLInputElement>();
  await show(<Switch ref={ref} name="notify" checked={false} onChange={() => {}} icon="bell" label="Уведомления" />);
  expect(ref.current).toBe($("button"));
  expect($("button").getAttribute("name")).toBe("notify");
});

test("Switch со значком: промис занимает кнопку, отказ уведомлением", async () => {
  let finish!: () => void;
  const wait = new Promise<void>((done) => (finish = done));
  await show(<Switch checked={false} onChange={() => wait} icon="bell" label="Уведомления" />);
  await click($("button"));
  expect($("button").getAttribute("aria-busy")).toBe("true");
  await act(async () => finish());
  expect($("button").getAttribute("aria-busy")).toBeNull();
  await show(<Switch checked={false} onChange={() => Promise.reject(new Error("нет"))} icon="bell" label="Уведомления" />);
  await click($("button"));
  expect(document.body.textContent).toContain("Не получилось");
});

function Days({ onChange }: { onChange?: (value: string[]) => void }) {
  const [days, setDays] = useState<string[]>(["mon"]);
  return (
    <Segments
      multiple
      label="Дни"
      value={days}
      onChange={(next) => {
        setDays(next);
        onChange?.(next);
      }}
      options={{ mon: "Пн", tue: "Вт", wed: "Ср" }}
    />
  );
}

test("Segments multiple: несколько отмеченных в порядке вариантов, последний не снимается", async () => {
  const onChange = vi.fn();
  await show(<Days onChange={onChange} />);
  expect($('[role="group"]').getAttribute("aria-labelledby")).not.toBeNull();
  const boxes = () => all("input[type=checkbox]") as HTMLInputElement[];
  expect(boxes().map((box) => box.checked)).toEqual([true, false, false]);
  await click(boxes()[0]!);
  expect(onChange).not.toHaveBeenCalled();
  expect(boxes()[0]!.checked).toBe(true);
  await click(boxes()[2]!);
  expect(onChange).toHaveBeenLastCalledWith(["mon", "wed"]);
  await click(boxes()[1]!);
  expect(onChange).toHaveBeenLastCalledWith(["mon", "tue", "wed"]);
  await click(boxes()[0]!);
  expect(onChange).toHaveBeenLastCalledWith(["tue", "wed"]);
  expect(boxes().map((box) => box.checked)).toEqual([false, true, true]);
  expect($(".pui-segments").hasAttribute("data-multiple")).toBe(true);
});

test("Segments: значок или аватар слева, число справа, iconOnly оставляет имя для диктора, недоступный вариант", async () => {
  const options = [
    { value: "a", label: "Все", start: <Icon name="star" />, count: 12 },
    { value: "b", label: "Мои", start: <Avatar name="Анна" size={20} />, count: 0, disabled: true },
  ];
  await show(<Segments label="Задачи" value="a" onChange={() => {}} options={options} />);
  expect($('[role="radiogroup"]').classList.contains("pui-segments")).toBe(true);
  expect(all(".pui-segment-count").map((count) => count.textContent)).toEqual(["12", "0"]);
  expect(all(".pui-segment-label > :first-child")).toHaveLength(2);
  expect(el.querySelector(".pui-segment-label .pui-avatar")).not.toBeNull();
  expect(all("input").map((input) => (input as HTMLInputElement).disabled)).toEqual([false, true]);
  await show(<Segments label="Задачи" value="a" onChange={() => {}} options={options} iconOnly />);
  expect($(".pui-segments").classList.contains("pui-segments-icons")).toBe(true);
  expect(all(".pui-segment-count")).toHaveLength(0);
  expect(all("input").map((input) => input.getAttribute("aria-label"))).toEqual(["Все", "Мои"]);
});

test("Segments multiple: промис занимает изменённый вариант", async () => {
  let finish!: () => void;
  const wait = new Promise<void>((done) => (finish = done));
  await show(<Segments multiple label="Дни" value={["a"] as string[]} onChange={() => wait} options={{ a: "А", b: "Б" }} />);
  await click(all("input")[1]!);
  expect($(".pui-segments").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-segment").map((segment) => segment.hasAttribute("data-busy"))).toEqual([false, true]);
  await act(async () => finish());
  expect($(".pui-segments").getAttribute("aria-busy")).toBeNull();
});

test("ButtonGroup: группа с именем, кнопки внутри остаются кнопками, вертикально, класс и id", async () => {
  const onClick = vi.fn();
  await show(
    <ButtonGroup ariaLabel="Действия над заявкой" id="g" className="mine">
      <Button onClick={() => onClick("a")}>Принять</Button>
      <Button onClick={() => onClick("b")}>Отклонить</Button>
    </ButtonGroup>
  );
  const group = $('[role="group"]');
  expect(group.getAttribute("aria-label")).toBe("Действия над заявкой");
  expect(group.id).toBe("g");
  expect(group.classList.contains("mine")).toBe(true);
  expect(group.classList.contains("pui-button-group-vertical")).toBe(false);
  await click(all("button")[1]!);
  expect(onClick).toHaveBeenLastCalledWith("b");
  await show(<ButtonGroup orientation="vertical"><Button>Раз</Button><Button>Два</Button></ButtonGroup>);
  expect($('[role="group"]').classList.contains("pui-button-group-vertical")).toBe(true);
  expect($('[role="group"]').hasAttribute("aria-label")).toBe(false);
});

test("ButtonGroup: danger в самой группе обычный, а в панели, которую открыла кнопка группы, залит красным", async () => {
  await show(
    <ButtonGroup>
      <Button danger>Отклонить</Button>
      <Popover trigger={<IconButton icon="chevron-down" label="Ещё" />}>
        <Button danger>Удалить</Button>
      </Popover>
    </ButtonGroup>
  );
  expect($(".pui-button").className).not.toContain("pui-button-danger");
  await click($(".pui-icon-button"));
  const inside = $(".pui-popover .pui-button", document.body);
  expect(inside.className).toContain("pui-button-primary pui-button-danger");
});

test("ButtonGroup: тихая часть в рамке группы с обычной подписью, у недоступной части черта остаётся, синий столбик только у доступной primary", () => {
  const G = ".pui-button-group:not(.pui-button-group-vertical):has(> .pui-button)";
  // danger без primary Button рисует как ghost: в группе он в рамке, как остальные, и без красной подписи
  expect(rule(".pui-button-group > .pui-button-ghost:enabled")?.body).toBe("border-color: var(--pui-border); background: var(--pui-button); color: var(--pui-foreground);");
  expect(rule(".pui-button-group > .pui-button-ghost:disabled")?.body).toBe("background: var(--pui-button-disabled);");
  // Черта между кнопками на месте, столбик закрашен цветом недоступной кнопки
  expect(rule(`${G} > :is(.pui-button, .pui-icon-button):disabled:not(:nth-child(1 of .pui-button, .pui-icon-button))::before`)?.body).toBe(
    "border-color: transparent; background: linear-gradient(var(--pui-border), var(--pui-border)) center / 1px calc(100% - 12px) no-repeat var(--pui-button-disabled);",
  );
  expect(rule(`${G} > .pui-button-primary:enabled:not(:nth-child(1 of .pui-button, .pui-icon-button))::before`)).toBeTruthy();
  expect(rule(`${G} > :is(.pui-button, .pui-icon-button):not(:nth-child(1 of .pui-button, .pui-icon-button))`)?.body).toContain("margin-inline-start: 1px;");
});

test("Строка без фона одного размера, маленькой она бывает только в группе", async () => {
  await show(
    <>
      <Button variant="ghost" size="sm" icon="download">Скачать</Button>
      <ButtonGroup ariaLabel="Действия">
        <Button variant="ghost" size="sm">Ещё</Button>
      </ButtonGroup>
    </>
  );
  const [row, grouped] = all("button");
  expect(row!.classList.contains("pui-button-md")).toBe(true);
  expect(grouped!.classList.contains("pui-button-sm")).toBe(true);
});
