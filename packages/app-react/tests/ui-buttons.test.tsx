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
  expect($(".pui-segments").classList.contains("pui-segments-icons")).toBe(true);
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
  expect($(".pui-segments").getAttribute("aria-busy")).toBe("true");
  expect(all(".pui-segment").map((segment) => segment.hasAttribute("data-busy"))).toEqual([false, true]);
  await act(async () => finish());
  expect($(".pui-segments").getAttribute("aria-busy")).toBeNull();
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
