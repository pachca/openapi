import assert from "node:assert/strict";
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
