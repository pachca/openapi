import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Button } from "../src/ui/Button.tsx";
import { ButtonGroup } from "../src/ui/ButtonGroup.tsx";
import { Icon } from "../src/ui/Icon.tsx";
import { Toggle } from "../src/ui/Toggle.tsx";
import { ToggleGroup } from "../src/ui/ToggleGroup.tsx";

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

test("Toggle: aria-pressed, нажатие отдаёт противоположное, значок отдельно и вместо названия", async () => {
  const onPressedChange = vi.fn();
  await show(<Toggle pressed={false} onPressedChange={onPressedChange}>Только мои</Toggle>);
  const button = $<HTMLButtonElement>("button");
  expect(button.getAttribute("aria-pressed")).toBe("false");
  expect(button.classList.contains("pui-toggle")).toBe(true);
  await click(button);
  expect(onPressedChange).toHaveBeenLastCalledWith(true);
  await show(<Toggle pressed onPressedChange={onPressedChange} icon="star">Важные</Toggle>);
  expect($("button").getAttribute("aria-pressed")).toBe("true");
  expect(el.querySelector("svg.pui-icon")).not.toBeNull();
  await click($("button"));
  expect(onPressedChange).toHaveBeenLastCalledWith(false);
  await show(<Toggle pressed={false} onPressedChange={onPressedChange} icon="bell" label="Уведомления" />);
  expect($("button").getAttribute("aria-label")).toBe("Уведомления");
  expect($("button").textContent).toBe("");
  expect($("button").getAttribute("aria-pressed")).toBe("false");
  await click($("button"));
  expect(onPressedChange).toHaveBeenLastCalledWith(true);
  await show(<Toggle pressed={false} onPressedChange={onPressedChange} disabled>Недоступно</Toggle>);
  await click($("button"));
  expect(onPressedChange).toHaveBeenCalledTimes(3);
});

test("Toggle из одного значка: id, стиль, aria и ref доходят до кнопки, как у кнопки с названием", async () => {
  let node: HTMLButtonElement | null = null;
  await show(
    <Toggle
      pressed
      onPressedChange={() => {}}
      icon="bell"
      label="Уведомления"
      id="bell"
      style={{ marginLeft: 3 }}
      aria-describedby="note"
      data-place="head"
      ref={(button) => void (node = button)}
      wide
      compactIcon="plus"
    />
  );
  const button = $<HTMLButtonElement>("button");
  expect(node).toBe(button);
  expect(button.id).toBe("bell");
  expect(button.style.marginLeft).toBe("3px");
  expect(button.getAttribute("aria-describedby")).toBe("note");
  expect(button.dataset.place).toBe("head");
  expect(button.classList.contains("pui-icon-button")).toBe(true);
  expect(button.classList.contains("pui-wide")).toBe(false);
  expect(button.hasAttribute("wide")).toBe(false);
  expect(button.hasAttribute("compacticon")).toBe(false);
});

test("Button: текст в своём элементе, чтобы в узком месте кончаться многоточием", async () => {
  await show(<Button icon="plus">Добавить участника</Button>);
  expect($(".pui-button > .pui-button-label > .pui-button-text").textContent).toBe("Добавить участника");
  expect($(".pui-button-label > svg + .pui-button-text")).toBeTruthy();
});

test("Button: danger красит любую кнопку: у primary заливка, у остальных подпись без рамки", async () => {
  await show(
    <>
      <Button variant="primary" danger>Удалить</Button>
      <Button danger>Сбросить</Button>
      <Button variant="ghost" icon="trash-2" danger>Удалить бота</Button>
      <Button variant="link" danger>Отозвать</Button>
      <Button>Отменить</Button>
    </>
  );
  const [primary, secondary, ghost, link, plain] = all("button");
  expect(primary!.className).toContain("pui-button-primary pui-button-danger");
  // Белой с рамкой и красной подписью в Пачке нет
  expect(secondary!.className).toContain("pui-button-ghost pui-button-danger");
  expect(secondary!.classList.contains("pui-button-secondary")).toBe(false);
  expect(ghost!.className).toContain("pui-button-ghost pui-button-danger");
  expect(link!.className).toContain("pui-button-link pui-button-danger");
  for (const button of [primary, secondary, ghost, link]) expect(button!.hasAttribute("danger")).toBe(false);
  expect(plain!.classList.contains("pui-button-danger")).toBe(false);
  // Залитая красная как fill destructive в вебе, у остальных красная подпись, как ghost destructive «Удалить бота»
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

test("Button ghost как в вебе: обычная с отступами 20 и значком в 12, маленькая 32 со значком в 4", () => {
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

test("Toggle: нажатая с названием как выбранный день повтора, недоступная нажатая видна нажатой, в узкой шапке тоже", () => {
  expect(rule('.pui-button.pui-toggle[aria-pressed="true"]')?.body).toBe("border-color: transparent; background: var(--pui-primary-soft); color: var(--pui-foreground-primary); box-shadow: none;");
  // Общее правило недоступной слабее нажатой: подложка нажатой остаётся, подпись серая, как у ToggleGroup
  expect(rule('.pui-button.pui-toggle[aria-pressed="true"]:disabled')?.body).toBe("color: var(--pui-foreground-disabled);");
  expect(rule('.pui-segment-input:disabled:checked + .pui-chip, .pui-chip:disabled[aria-pressed="true"]', rulesOf("50-choices.css"))?.body).toBe("background: var(--pui-primary-soft); color: var(--pui-foreground-disabled);");
  // Наведение на часть группы не перекрашивает нажатую
  for (const at of ["@media (hover: hover)", "@media (hover: none)"]) {
    const group = base.filter((one) => one.around.includes(at) && one.selector.startsWith(".pui-button-group:has(> .pui-button) > :is(.pui-button-secondary, .pui-button-ghost, .pui-icon-button)"));
    expect(group.length, at).toBe(1);
    expect(group[0]!.selector, at).toContain(':not([aria-pressed="true"])');
  }
  // В узкой шапке Page кнопка со значком становится значком, нажатая остаётся нажатой
  const narrow = rulesOf("20-layout.css").filter((one) => one.around.includes("@container pui (max-width: 700px)") && one.selector.includes('.pui-toggle[aria-pressed="true"]'));
  expect(narrow.map((one) => one.body)).toEqual([
    "border-color: transparent; background: var(--pui-primary-soft); box-shadow: none; color: var(--pui-foreground-primary);",
    "color: var(--pui-foreground-disabled);",
  ]);
  // Два значка в узкой шапке стоят в ряд: сжимаются вкладки, а не кнопки
  const row = rulesOf("20-layout.css").filter((one) => one.around.includes("@container pui (max-width: 700px)") && one.selector.endsWith(" > .pui-page-actions") && one.selector.includes("pui-button-compact"));
  expect(row.map((one) => one.body)).toContain("flex: none; flex-wrap: nowrap;");
});

test("Toggle: промис занимает кнопку, отказ уведомлением", async () => {
  let finish!: () => void;
  const wait = new Promise<void>((done) => (finish = done));
  await show(<Toggle pressed={false} onPressedChange={() => wait}>Закрепить</Toggle>);
  await click($("button"));
  expect($("button").getAttribute("aria-busy")).toBe("true");
  await act(async () => finish());
  expect($("button").getAttribute("aria-busy")).toBeNull();
  await show(<Toggle pressed={false} onPressedChange={() => Promise.reject(new Error("нет"))}>Закрепить</Toggle>);
  await click($("button"));
  expect(document.body.textContent).toContain("Не получилось");
});

function Days({ onChange }: { onChange?: (value: string[]) => void }) {
  const [days, setDays] = useState<string[]>(["mon"]);
  return (
    <ToggleGroup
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

test("ToggleGroup: несколько отмеченных, порядок как у вариантов, снятие, подпись группы", async () => {
  const onChange = vi.fn();
  await show(<Days onChange={onChange} />);
  expect($('[role="group"]').getAttribute("aria-labelledby")).not.toBeNull();
  const boxes = () => all("input[type=checkbox]") as HTMLInputElement[];
  expect(boxes().map((box) => box.checked)).toEqual([true, false, false]);
  await click(boxes()[2]!);
  expect(onChange).toHaveBeenLastCalledWith(["mon", "wed"]);
  await click(boxes()[1]!);
  expect(onChange).toHaveBeenLastCalledWith(["mon", "tue", "wed"]);
  await click(boxes()[0]!);
  expect(onChange).toHaveBeenLastCalledWith(["tue", "wed"]);
  expect(boxes().map((box) => box.checked)).toEqual([false, true, true]);
  expect(all(".pui-segment-label").map((label) => label.textContent)).toEqual(["Пн", "Вт", "Ср"]);
  // Кнопки равной ширины, как дни повтора в Пачке, а не переключатель в рамке
  expect($(".pui-toggles").classList.contains("pui-toggles-icons")).toBe(false);
  expect(all(".pui-toggles > .pui-chip-place > .pui-segment-input + .pui-chip")).toHaveLength(3);
  expect(el.querySelector(".pui-segments")).toBeNull();
});

test("ToggleGroup: iconOnly прячет подписи и оставляет имя для диктора, недоступный вариант, всё группа недоступна", async () => {
  await show(
    <ToggleGroup
      label="Текст"
      value={["b"]}
      onChange={() => {}}
      iconOnly
      options={[
        { value: "b", label: "Жирный", start: <Icon name="star" /> },
        { value: "i", label: "Курсив", start: <Icon name="bell" />, disabled: true },
      ]}
    />
  );
  expect($(".pui-toggles").classList.contains("pui-toggles-icons")).toBe(true);
  expect(all(".pui-toggle-place > .pui-segment-input + .pui-toggle-icon svg")).toHaveLength(2);
  expect(all(".pui-chip")).toHaveLength(0);
  expect(all("input").map((input) => input.getAttribute("aria-label"))).toEqual(["Жирный", "Курсив"]);
  expect(all("input").map((input) => (input as HTMLInputElement).disabled)).toEqual([false, true]);
  await show(<ToggleGroup label="Текст" value={[]} onChange={() => {}} disabled options={{ a: "А", b: "Б" }} />);
  expect(all("input").every((input) => (input as HTMLInputElement).disabled)).toBe(true);
});

test("ToggleGroup: промис занимает изменённый вариант, отказ уведомлением", async () => {
  let finish!: () => void;
  const wait = new Promise<void>((done) => (finish = done));
  await show(<ToggleGroup label="Дни" value={["a"] as string[]} onChange={() => wait} options={{ a: "А", b: "Б" }} />);
  await click(all("input")[1]!);
  expect($(".pui-toggles").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-chip").map((chip) => chip.hasAttribute("data-busy"))).toEqual([false, true]);
  await act(async () => finish());
  expect($(".pui-toggles").getAttribute("aria-busy")).toBeNull();
});

test("ButtonGroup: группа с именем, кнопки внутри остаются кнопками, вертикально, класс и id", async () => {
  const onClick = vi.fn();
  await show(
    <ButtonGroup label="Действия над заявкой" id="g" className="mine">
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

test("ButtonGroup: тихая часть в рамке группы с обычной подписью, у недоступной части черта остаётся, синий столбик только у доступной primary", () => {
  const G = ".pui-button-group:not(.pui-button-group-vertical):has(> .pui-button)";
  // danger без primary Button рисует как ghost: в группе он в рамке, как остальные, и без красной подписи
  expect(rule(".pui-button-group > .pui-button-ghost:enabled")?.body).toBe("border-color: var(--pui-border); background: var(--pui-button); color: var(--pui-foreground);");
  expect(rule(".pui-button-group > .pui-button-ghost:disabled")?.body).toBe("background: var(--pui-button-disabled);");
  // Как в DoubleButton веба: черта на месте, столбик закрашен цветом недоступной кнопки
  expect(rule(`${G} > :is(.pui-button, .pui-icon-button):disabled:not(:nth-child(1 of .pui-button, .pui-icon-button))::before`)?.body).toBe(
    "border-color: transparent; background: linear-gradient(var(--pui-border), var(--pui-border)) center / 1px calc(100% - 12px) no-repeat var(--pui-button-disabled);",
  );
  expect(rule(`${G} > .pui-button-primary:enabled:not(:nth-child(1 of .pui-button, .pui-icon-button))::before`)).toBeTruthy();
  expect(rule(`${G} > :is(.pui-button, .pui-icon-button):not(:nth-child(1 of .pui-button, .pui-icon-button))`)?.body).toContain("margin-inline-start: 1px;");
});
