import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Avatar } from "../src/ui/Avatar.tsx";
import { AvatarGroup } from "../src/ui/AvatarGroup.tsx";
import { Button } from "../src/ui/Button.tsx";
import { Counter } from "../src/ui/Counter.tsx";
import { Banner } from "../src/ui/Banner.tsx";
import { Board } from "../src/ui/Board.tsx";
import { BoardCard } from "../src/ui/BoardCard.tsx";
import { Dot } from "../src/ui/Dot.tsx";
import { Tag } from "../src/ui/Tag.tsx";
import { EmojiIcon } from "../src/ui/EmojiIcon.tsx";
import { Empty } from "../src/ui/Empty.tsx";
import { ErrorScreen } from "../src/ui/ErrorScreen.tsx";
import { Loading } from "../src/ui/Loading.tsx";
import { Person } from "../src/ui/Person.tsx";
import { Skeleton } from "../src/ui/Skeleton.tsx";
import { Table } from "../src/ui/Table.tsx";
import { Badge } from "../src/ui/Badge.tsx";
import { Tooltip } from "../src/ui/Tooltip.tsx";
import { IconButton } from "../src/ui/IconButton.tsx";
import { Poll } from "../src/ui/Poll.tsx";
import { ListInput, type ListInputItem } from "../src/ui/ListInput.tsx";
import { BarList } from "../src/ui/BarList.tsx";
import { Progress } from "../src/ui/Progress.tsx";
import { Split } from "../src/ui/Split.tsx";
import { ICONS } from "../src/ui/icons.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let place: HTMLElement;

async function render(node: ReactNode) {
  if (!root) {
    place = document.createElement("div");
    document.body.append(place);
    root = createRoot(place);
  }
  await act(async () => root!.render(<StrictMode>{node}</StrictMode>));
  return place;
}

const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const $ = <E extends HTMLElement = HTMLElement>(selector: string, inside: ParentNode = document): E => {
  const found = inside.querySelector<E>(selector);
  assert(found, `нет ${selector}`);
  return found;
};
const all = (selector: string, inside: ParentNode = document) => [...inside.querySelectorAll<HTMLElement>(selector)];
const text = (el: Element) => el.textContent ?? "";
const byText = (selector: string, value: string) => {
  const found = all(selector).find((el) => text(el) === value);
  assert(found, `нет «${value}»`);
  return found;
};
const toasts = () => all(".pui-toast:not([data-leaving]) p").map(text);
const point = (el: Element, type: "pointerover" | "pointerout", pointerType = "mouse") =>
  act(async () => void el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget: document.body } as PointerEventInit)));
const tips = () => all(".pui-tip:not([data-leaving])").map(text);

async function press(el: Element) {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      el.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0 }));
  });
}
const key = (el: Element, name: string) =>
  act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));

/** Обещание, которое завершает сам тест. */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => ((resolve = yes), (reject = no)));
  return { promise, resolve: () => act(async () => resolve()), reject: () => act(async () => reject(new Error("нет"))) };
}

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(async () => {
  // Отказ автору пишется в консоль ошибкой, строки пишет React: их быть не должно
  expect(vi.mocked(console.error).mock.calls.filter(([first]) => typeof first === "string")).toEqual([]);
  await act(async () => root?.unmount());
  root = undefined;
  place?.remove();
  for (const button of all(".pui-toast button[aria-label='Закрыть']")) await press(button);
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- Avatar, Person, Badge…

test("Avatar: буквы, имя для диктора, один цвет у одного имени", async () => {
  const el = await render(
    <>
      <Avatar name="Анна Смирнова" />
      <Avatar name="  анна   смирнова  " size={20} />
      <Avatar name="Анна Смирнова" size={88} />
      <Avatar name="Отпуска команды" shape="square" />
      <Avatar name="ООО «Ромашка»" />
      <Avatar name="" />
      <Avatar name="Бот" icon="bot" decorative />
    </>
  );
  const list = all(".pui-avatar", el);
  expect(list.map(text)).toEqual(["АС", "АС", "АС", "О", "ОР", "", ""]);
  expect(list[0]!.getAttribute("role")).toBe("img");
  expect(list[0]!.getAttribute("aria-label")).toBe("Анна Смирнова");
  // Цвет у лица внутри корня: вырез под точку «в сети» маскирует только его
  const color = (i: number) => $(".pui-avatar-face", list[i]!).className.match(/pui-avatar-c\d/)?.[0];
  expect(color(0)).toBeDefined();
  expect(color(2)).toBe(color(0));
  expect(list[6]!.getAttribute("aria-hidden")).toBe("true");
  expect(list[6]!.getAttribute("aria-label")).toBeNull();
  expect(list[6]!.querySelector("svg")).not.toBeNull();
});

test("Avatar: точка «в сети» с вырезом, как в Пачке, и имя для диктора с ней", async () => {
  const el = await render(
    <>
      <Avatar name="Анна Смирнова" presence="online" />
      <Avatar name="Анна Смирнова" presence="away" size={60} />
      <Avatar name="Анна Смирнова" presence="offline" />
      <Avatar name="Заявки" shape="square" presence="online" />
      <Avatar name="Анна Смирнова" presence="online" decorative />
    </>
  );
  const [online, away, offline, square, decorative] = all(".pui-avatar", el);
  expect(online!.dataset.presence).toBe("online");
  expect(online!.getAttribute("aria-label")).toBe("Анна Смирнова, в сети");
  expect(away!.dataset.presence).toBe("away");
  expect(away!.getAttribute("aria-label")).toBe("Анна Смирнова, нет на месте");
  expect(away!.classList.contains("pui-avatar-60")).toBe(true);
  expect(offline!.hasAttribute("data-presence")).toBe(false);
  expect(offline!.getAttribute("aria-label")).toBe("Анна Смирнова");
  // У квадратного аватара приложения точки не бывает
  expect(square!.hasAttribute("data-presence")).toBe(false);
  expect(decorative!.dataset.presence).toBe("online");
  expect(decorative!.getAttribute("aria-label")).toBeNull();
  // Корень держит только лицо: точку рисует ::after корня поверх выреза
  expect([...online!.children].map((child) => child.className)).toEqual([expect.stringMatching(/^pui-avatar-face pui-avatar-c\d$/)]);
});

test("CSS: точка и вырез аватара для каждого размера", () => {
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  const vars = (selector: string) => {
    const body = new RegExp(`\\n\\s*${selector.replace(/\./g, "\\.")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    const get = (name: string) => new RegExp(`--pui-avatar-${name}: ([^;]+);`).exec(body)?.[1];
    return [get("dot"), get("dot-at"), get("cut")];
  };
  const cut = (r: string, at: string) => `radial-gradient(circle ${r} at ${at} ${at}, transparent 98%, #000)`;
  expect(vars(".pui-avatar")).toEqual(["10px", "0px", cut("7px", "31px")]);
  expect(vars(".pui-avatar-20")).toEqual(["8px", "-1px", cut("6px", "17px")]);
  expect(vars(".pui-avatar-28")).toEqual(["8px", "0px", cut("6px", "24px")]);
  expect(vars(".pui-avatar-48")).toEqual(["10px", "2px", cut("7px", "41px")]);
  expect(vars(".pui-avatar-60")).toEqual(["12px", "3px", cut("8.75px", "51.25px")]);
  expect(vars(".pui-avatar-88")).toEqual(["14px", "6px", cut("9px", "75px")]);
  expect(vars(".pui-avatar-112")).toEqual(["14px", "10px", cut("9px", "95px")]);
  expect(vars(".pui-avatar-240")).toEqual(["14px", "28px", cut("9px", "205px")]);
  // Квадрат приложения от 48: доля 28% и жирная буква 26 у 48 и 44 у 88
  expect(css).toContain(".pui-avatar-square:is(.pui-avatar-48, .pui-avatar-60, .pui-avatar-88, .pui-avatar-112, .pui-avatar-240) { border-radius: 28%; font-weight: 700; }");
  expect(css).toContain(".pui-avatar-square.pui-avatar-48 { font-size: 26px; }");
  expect(css).toContain(".pui-avatar-square.pui-avatar-88 { font-size: 44px; }");
  expect(css).toContain(".pui-avatar[data-presence] > .pui-avatar-face { -webkit-mask-image: var(--pui-avatar-cut); mask-image: var(--pui-avatar-cut); }");
  expect(css).toMatch(/\.pui-avatar\[data-presence\]::after \{[^}]*background: var\(--pui-green\)/);
  expect(css).toContain('.pui-avatar[data-presence="away"]::after { background: var(--pui-yellow); }');
  // Корень не обрезает: иначе точка у края 20 пикселей (right -1) срезалась бы
  expect(/\n\s*\.pui-avatar \{([^}]*)\}/.exec(css)?.[1]).not.toContain("overflow");
});

test("Avatar: картинка не загрузилась, остаются буквы, новая картинка пробуется заново", async () => {
  const el = await render(<Avatar name="Иван Петров" src="/a.png" />);
  expect(text($(".pui-avatar", el))).toBe("");
  await act(async () => void $("img", el).dispatchEvent(new Event("error")));
  expect(el.querySelector("img")).toBeNull();
  expect(text($(".pui-avatar", el))).toBe("ИП");
  await render(<Avatar name="Иван Петров" src="/b.png" />);
  await act(async () => void $("img", el).dispatchEvent(new Event("load")));
  expect($("img", el).className).toBe("pui-shown");
  await render(<Avatar name="Иван Петров" src={null} />);
  expect(text($(".pui-avatar", el))).toBe("ИП");
});

test("Avatar, Dot, AvatarGroup: имя в подсказке Пачки под указателем, а не в title, на касание её нет", async () => {
  const el = await render(
    <>
      <Avatar name="Анна Смирнова" />
      <Dot label="Непрочитано" />
      <Avatar name="Бот" decorative />
      <Tooltip content="Своя">
        <Avatar name="Иван Петров" />
      </Tooltip>
      <AvatarGroup people={["Анна", "Иван", "Мария", "Олег"].map((name) => ({ name }))} />
    </>
  );
  expect(all("[title]", el)).toHaveLength(0);
  const [avatar, decorative, inside] = all(".pui-avatar", el);
  await point(avatar!, "pointerover", "touch");
  await wait(350);
  expect(tips()).toEqual([]);
  await point(avatar!, "pointerover");
  await wait(350);
  expect(tips()).toEqual(["Анна Смирнова"]);
  expect($(".pui-tip").getAttribute("aria-hidden")).toBe("true");
  await point(avatar!, "pointerout");
  await point($(".pui-dot", el), "pointerover");
  await wait(20);
  expect(tips()).toEqual(["Непрочитано"]);
  await point($(".pui-dot", el), "pointerout");
  await point(decorative!, "pointerover");
  await wait(350);
  expect(tips()).toEqual([]);
  await point(decorative!, "pointerout");
  await point(inside!, "pointerover");
  await wait(350);
  expect(tips()).toEqual(["Своя"]);
  await point(inside!, "pointerout");
  await point($(".pui-avatars-rest", el), "pointerover");
  await wait(20);
  expect(tips()).toEqual(["Олег"]);
  await point($(".pui-avatars-rest", el), "pointerout");
  await wait(200);
});

test("Person: имя читается один раз, вторая строка и бейдж на месте", async () => {
  const el = await render(<Person name="Анна Смирнова" description="Дизайнер" badge={<Badge>Гость</Badge>} />);
  expect(all("[aria-label]", el)).toHaveLength(0);
  expect(text($(".pui-person-text", el))).toBe("Анна СмирноваГостьДизайнер");
  expect($(".pui-avatar", el).className).toContain("pui-avatar-36");
});

test("Person: точка «в сети» на аватаре, диктор читает её после имени", async () => {
  const el = await render(
    <>
      <Person name="Анна Смирнова" presence="online" />
      <Person name="Дарья Титова" presence="away" />
      <Person name="Олег" presence="offline" />
    </>
  );
  const [anna, daria, oleg] = all(".pui-person", el);
  expect($(".pui-avatar", anna!).dataset.presence).toBe("online");
  expect(text($(".pui-person-who .pui-hidden", anna!))).toBe(", в сети");
  expect(text($(".pui-person-who .pui-hidden", daria!))).toBe(", нет на месте");
  expect(oleg!.querySelector(".pui-hidden")).toBeNull();
  expect($(".pui-avatar", oleg!).hasAttribute("data-presence")).toBe(false);
});

test("Person: с onClick это кнопка, отказ обработчика показывает уведомление", async () => {
  const el = await render(<Person name="Анна Смирнова" onClick={() => Promise.reject(new Error("нет"))} />);
  const button = el.querySelector("button")!;
  expect([button.type, button.className]).toEqual(["button", "pui-person pui-person-action"]);
  await act(async () => button.click());
  expect(document.body.textContent).toContain("Не получилось");
});

test("Person: статус эмодзи после имени, название и срок в подсказке под указателем", async () => {
  // Часы только для Date: срок считается от «сейчас», а таймеры подсказки идут как обычно
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 10, 12, 0) });
  onTestFinished(() => void vi.useRealTimers());
  const el = await render(<Person name="Анна" status={{ emoji: "🏖", title: "В отпуске", until: "2026-12-12T18:00" }} badge={<Badge>Гость</Badge>} />);
  expect([...$(".pui-person-who", el).children].map((child) => child.className)).toEqual(["pui-person-name", "pui-status"]);
  const emoji = $(".pui-status-emoji", el);
  expect(text(emoji)).toBe("🏖");
  expect(emoji.getAttribute("aria-label")).toBe("Статус: В отпуске, до 12.12 18:00");
  // Название и срок написаны рядом строкой: CSS показывает их только без наведения (телефон), там подсказки нет
  expect(text($(".pui-status-text", el))).toBe("В отпуске до 12.12");
  expect($(".pui-status-text", el).getAttribute("aria-hidden")).toBe("true");
  expect(readFileSync("src/ui/css/60-data.css", "utf8")).toContain(".pui-person-who > .pui-status { flex-shrink: 1000; min-width: 14px; }");
  await point(emoji, "pointerover");
  await wait(350);
  expect(tips()).toEqual(["🏖В отпускедо 12.12 18:00"]);
  await point(emoji, "pointerout");
  await wait(200);
  await render(<Person name="Анна" status={{ emoji: "🏖" }} />);
  expect($(".pui-status-emoji", el).getAttribute("aria-label")).toBe("Статус: Без названия");
  await render(<Person name="Анна" status={{ emoji: "" }} />);
  expect(el.querySelector(".pui-status")).toBeNull();
});

test("AvatarGroup: первые три и число остальных, имена всех", async () => {
  const people = ["Анна", "Иван", "Мария", "Олег", "Юлия"].map((name) => ({ name }));
  const el = await render(<AvatarGroup people={people} />);
  expect(all(".pui-avatar", el)).toHaveLength(3);
  expect(text($(".pui-avatars-rest", el))).toBe("+2");
  expect($(".pui-avatars", el).getAttribute("aria-label")).toBe("Анна, Иван, Мария, Олег, Юлия");
  await render(<AvatarGroup people={[]} />);
  expect(text(el)).toBe("");
});

test("Badge: `md` выше на 4", async () => {
  const el = await render(
    <>
      <Badge>Гость</Badge>
      <Badge size="md">Гость</Badge>
    </>
  );
  const [sm, md] = all(".pui-badge", el);
  expect(sm!.classList.contains("pui-badge-md")).toBe(false);
  expect(md!.classList.contains("pui-badge-md")).toBe(true);
  expect(readFileSync("src/ui/css/60-data.css", "utf8")).toContain(".pui-badge-md { padding: 4px 10px; }");
});

test("Counter, Dot, EmojiIcon", async () => {
  const el = await render(
    <>
      <Counter value={0} />
      <Counter value={7} />
      <Counter value={100} />
      <Counter value={1200} max={999} />
      <Dot />
      <Dot label="Непрочитано" />
      <EmojiIcon emoji="🏖" />
    </>
  );
  expect(all(".pui-counter", el).map(text)).toEqual(["7", "99+", "999+"]);
  const dots = all(".pui-dot", el);
  expect(dots.map((dot) => dot.getAttribute("aria-label"))).toEqual([null, "Непрочитано"]);
  expect(dots[0]!.getAttribute("aria-hidden")).toBe("true");
  expect($(".pui-emoji", el).getAttribute("aria-hidden")).toBe("true");
  // Цвет кружка одной переменной: её же берёт кружок тега
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toContain(".pui-dot-green { --pui-own: var(--pui-green); }");
  expect(css).not.toContain(".pui-dot-green::before");
});

test("Dot с подписью: кружок 12 через 6 от текста, текст читается сам", async () => {
  const el = await render(
    <>
      <Dot tone="green">В сети</Dot>
      <Dot color="#FFA84F">Маркетинг</Dot>
    </>
  );
  const [online, own] = all(".pui-dot", el);
  expect(online!.className).toBe("pui-dot pui-dot-text pui-dot-green");
  expect(online!.hasAttribute("aria-hidden")).toBe(false);
  expect(online!.hasAttribute("role")).toBe(false);
  expect(text(online!)).toBe("В сети");
  expect(own!.style.getPropertyValue("--pui-own")).toBe("#FFA84F");
  await point(online!, "pointerover");
  await wait(350);
  expect(tips()).toEqual([]);
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toContain(".pui-dot-text::before { flex: none; width: 12px; height: 12px; }");
  expect(/\.pui-dot-text \{[^}]*gap: 6px/.test(css)).toBe(true);
});

test("Tag: крупный кружок цвета тега и название, свой цвет попадает в кружок", async () => {
  const el = await render(
    <>
      <Tag>Вся_компания</Tag>
      <Tag color="#8739E5">Design</Tag>
      <Tag tone="green">Найм</Tag>
    </>
  );
  const tags = all(".pui-tag", el);
  expect(tags.map(text)).toEqual(["Вся_компания", "Design", "Найм"]);
  expect(tags.every((tag) => $(".pui-dot", tag).classList.contains("pui-dot-lg"))).toBe(true);
  // Без цвета кружок бледный, а не серый
  expect($(".pui-dot", tags[0]!).style.getPropertyValue("--pui-own")).toBe("var(--pui-accent-elevated)");
  expect($(".pui-dot", tags[0]!).classList.contains("pui-dot-gray")).toBe(false);
  // Тег без цвета везде с бледным кружком, и в ячейке таблицы тоже
  expect(tags.map((tag) => tag.classList.contains("pui-tag-plain"))).toEqual([false, false, false]);
  expect($(".pui-dot", tags[1]!).style.getPropertyValue("--pui-own")).toBe("#8739E5");
  expect($(".pui-dot", tags[2]!).classList.contains("pui-dot-green")).toBe(true);
  // Обрезанное название видно целиком под указателем
  expect($(".pui-tag-text", tags[0]!).getAttribute("title")).toBe("Вся_компания");
  await render(
    <Tag>
      <b>Жирный</b>
    </Tag>
  );
  expect($(".pui-tag-text", el).hasAttribute("title")).toBe(false);
});

test("Tag в таблице: строкой через 12, тот же тег с кружком 20, что везде", async () => {
  const rows = [{ id: 1, name: "Анна", tags: ["Финансы", "Москва"] }];
  const el = await render(
    <Table
      ariaLabel="Теги"
      rows={rows}
      rowKey={(row) => row.id}
      columns={[
        { title: "Имя", cell: (row) => row.name },
        { title: "Теги", cell: (row) => <>{row.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</> },
      ]}
    />
  );
  expect(el.querySelector(".pui-table td > .pui-tag + .pui-tag")).not.toBeNull();
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toContain(".pui-table td .pui-tag { margin-right: 12px; white-space: nowrap; }");
  expect(css).toContain(".pui-table td .pui-tag:last-child { margin-right: 0; }");
  // Кольца и мелкого текста у тега в таблице нет
  expect(css).not.toContain(".pui-table td .pui-tag > .pui-dot");
});

// ---------------------------------------------------------------- Banner, Empty, Loading, ErrorScreen

test("Banner: ошибка объявляется сразу, крестик закрывает один раз и сообщает об отказе", async () => {
  const closing = deferred();
  const onClose = vi.fn(() => closing.promise);
  const el = await render(
    <Banner tone="red" title="Не удалось" actions={<button>Повторить</button>} onClose={onClose}>
      Проверьте связь
    </Banner>
  );
  expect($(".pui-banner", el).getAttribute("role")).toBe("alert");
  expect(text(el)).toContain("Не удалось");
  expect(text(el)).toContain("Проверьте связь");
  const cross = $("button[aria-label='Закрыть']", el);
  await press(cross);
  await press(cross);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledWith();
  await closing.reject();
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
  await render(<Banner>Пояснение</Banner>);
  expect($(".pui-banner", el).getAttribute("role")).toBe("status");
  expect(el.querySelector("button")).toBeNull();
  // Значок тона цветом текста, свой его заменяет, false убирает
  expect(all(".pui-banner-icon", el)).toHaveLength(1);
  await render(<Banner icon={false}>Итог</Banner>);
  expect(all(".pui-banner-icon", el)).toHaveLength(0);
  expect($(".pui-banner-body", el).firstElementChild!.className).toBe("pui-banner-text");
  await render(<Banner icon="trophy">Итог</Banner>);
  expect(all(".pui-banner-icon", el)).toHaveLength(1);
});

test("Empty, Loading, Skeleton", async () => {
  const el = await render(
    <>
      <Empty title="Заявок пока нет" description="Создайте первую" icon="plus" actions={<button>Создать</button>} />
      <Loading>Считаем</Loading>
      <Skeleton lines={4} avatar />
    </>
  );
  expect(text($(".pui-empty", el))).toBe("Заявок пока нетСоздайте первуюСоздать");
  expect($(".pui-loading", el).getAttribute("role")).toBe("status");
  expect(all(".pui-skeleton .pui-skeleton-line", el)).toHaveLength(4);
  expect($(".pui-skeleton", el).getAttribute("aria-label")).toBe("Загрузка");
});

test("ErrorScreen: отказ своим текстом и без повтора, сбой общей фразой с повтором без аргументов", async () => {
  class FunctionError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) {
      super(message);
    }
  }
  (globalThis as { pachca?: unknown }).pachca = { FunctionError };
  const onRetry = vi.fn();
  const said = () => [$("[role=alert] p", place).textContent, place.querySelector("button")?.textContent ?? null];
  // Отказ по правилу приложения: повтор даст тот же ответ, кнопки нет
  await render(<ErrorScreen error={new FunctionError(403, "forbidden", "Раздел доступен только руководителям")} onRetry={onRetry} />);
  expect(said()).toEqual(["Раздел доступен только руководителям", null]);
  await render(<ErrorScreen error={new FunctionError(404, "not_found", "Заявки нет")} onRetry={onRetry} />);
  expect(said()).toEqual(["Заявки нет", null]);
  await render(<ErrorScreen error={new FunctionError(409, "version_changed", "outdated")} onRetry={onRetry} />);
  expect(said()).toEqual(["Вышла новая версия. Перезагрузите приложение", null]);
  // Частота и сбой проходят со второго раза
  await render(<ErrorScreen error={new FunctionError(429, "rate_limited", "Too many")} onRetry={onRetry} />);
  expect(said()).toEqual(["Слишком часто. Повторите через несколько секунд", "Попробовать снова"]);
  await render(<ErrorScreen error={new FunctionError(500, "function_error", "boom at line 3")} onRetry={onRetry} />);
  expect(said()).toEqual(["Откройте приложение заново или попробуйте позже", "Попробовать снова"]);
  await render(<ErrorScreen error={new TypeError("x is undefined")} onRetry={onRetry} />);
  expect(said()).toEqual(["Откройте приложение заново или попробуйте позже", "Попробовать снова"]);
  await press($("button", place));
  expect(onRetry.mock.calls).toEqual([[]]);
  await render(<ErrorScreen error={new TypeError("x is undefined")} />);
  expect(text(place)).not.toContain("undefined");
  expect(place.querySelector("button")).toBeNull();
  delete (globalThis as { pachca?: unknown }).pachca;
});

// reportError браузера доносит ошибку до журнала приложения. Отказ функции платформа записала сама, второй записи быть не должно
test("ошибка кода из отрисовки и обработчика идёт в reportError, отказ функции в консоль", async () => {
  class FunctionError extends Error {}
  const reportError = vi.fn();
  vi.stubGlobal("reportError", reportError);
  vi.stubGlobal("pachca", { FunctionError });
  onTestFinished(() => void vi.unstubAllGlobals());
  const [screen, handler, refused] = [new TypeError("x is undefined"), new Error("нет"), new FunctionError("занято")];
  await render(<ErrorScreen error={screen} />);
  await render(<ErrorScreen error={refused} />);
  await render(<Button onClick={() => Promise.reject(handler)}>Сохранить</Button>);
  await press($("button", place));
  await render(<Button onClick={() => Promise.reject(refused)}>Занять</Button>);
  await press($("button", place));
  expect([...new Set(reportError.mock.calls.map(([error]) => error))]).toEqual([screen, handler]);
  expect(console.error).toHaveBeenCalledWith(refused);
  expect(console.error).not.toHaveBeenCalledWith(handler);
});

test("ErrorScreen: грустное лицо 28 без подложки", async () => {
  await render(<ErrorScreen error={new TypeError("x")} />);
  const icon = $(".pui-error-screen > svg.pui-error-screen-icon", place);
  expect(icon.getAttribute("width")).toBe("28");
  expect(icon.querySelector("path")!.getAttribute("d")).toBe(ICONS.meh);
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  const rule = css.match(/\.pui-error-screen-icon \{[^}]*\}/)![0];
  expect(rule).toBe(".pui-error-screen-icon { flex: none; color: var(--pui-muted); }");
  expect(rule).not.toContain("border-radius: 50%");
  expect(rule).not.toContain("width: 60px");
});

test("Skeleton и строки-заготовки видны сразу и пульсируют", () => {
  const data = readFileSync("src/ui/css/60-data.css", "utf8");
  const layout = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(data.match(/\.pui-skeleton \{[^}]*\}/)![0]).not.toContain("pui-fade-in");
  expect(layout.match(/\.pui-list-skeleton > \.pui-skeleton-line \{[^}]*\}/)![0]).not.toContain("pui-fade-in");
  expect(data).not.toContain(".pui-table-wait .pui-skeleton-line {");
  expect(data).toMatch(/\.pui-skeleton-line \{[^}]*animation: pui-pulse 2s cubic-bezier\(0\.4, 0, 0\.6, 1\) infinite;/);
  expect(data).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.pui-skeleton-line, \.pui-skeleton-circle, \.pui-table \.pui-table-more\[aria-hidden\] > td \{ animation: none; \}/);
});

// ---------------------------------------------------------------- Table

type Row = { id: number; title: string; sum: number | null };
const ROWS: Row[] = [
  { id: 1, title: "Ноутбуки", sum: 412000 },
  { id: 2, title: "Кофе", sum: null },
];
const COLUMNS = [
  { title: "Заявка", cell: (row: Row) => row.title },
  { title: "Сумма", cell: (row: Row) => row.sum, align: "right" as const, width: 120 },
  { title: "Срок", cell: () => "", hideWhenNarrow: true },
];
const cells = (el: ParentNode) => all("tbody tr", el).map((row) => all("td", row).map(text));

test("Table: загрузка, пусто, строки, прочерк вместо пустого", async () => {
  const table = (rows: Row[] | undefined, empty?: ReactNode) => (
    <Table ariaLabel="Заявки" rows={rows} columns={COLUMNS} rowKey={(row) => row.id} empty={empty} />
  );
  const el = await render(table(undefined));
  expect($("table", el).getAttribute("aria-label")).toBe("Заявки");
  expect($("table", el).getAttribute("aria-busy")).toBe("true");
  expect(all("tbody tr", el)).toHaveLength(3);
  await render(table([]));
  expect(cells(el)).toEqual([["Пока ничего нет"]]);
  await render(table([], "Заявок нет"));
  expect(cells(el)).toEqual([["Заявок нет"]]);
  await render(table(ROWS));
  expect($("table", el).getAttribute("aria-busy")).toBeNull();
  expect(cells(el)).toEqual([
    ["Ноутбуки", "412000", "—"],
    ["Кофе", "—", "—"],
  ]);
  expect(all("th", el).map(text)).toEqual(["Заявка", "Сумма", "Срок"]);
  expect(all("th", el).every((th) => th.getAttribute("scope") === "col")).toBe(true);
  expect(el.querySelector("tbody button")).toBeNull();
  expect(all("td", el)[1]!.style.getPropertyValue("--pui-width")).toBe("120px");
});

test("Table: «Пусто» в таблице шире окна стоит во всю видимую ширину и на месте при прокрутке вбок", async () => {
  const el = await render(<Table ariaLabel="Заявки" rows={[]} columns={COLUMNS} rowKey={(row: Row) => row.id} empty="По запросу «ноутбуки для отдела продаж» ничего не найдено" />);
  const cell = $(".pui-table-none > td", el);
  expect(cell.getAttribute("colspan")).toBe("3");
  expect([...cell.children].map((child) => [child.className, child.textContent])).toEqual([["pui-table-none-body", "По запросу «ноутбуки для отдела продаж» ничего не найдено"]]);
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  // Ячейка без обрезки: иначе липкой обёртка была бы внутри неё, а не в прокрутке таблицы. Ширина как у «Показать ещё»: видимая часть
  expect(css).toContain(".pui-table .pui-table-none > td { max-width: none; padding: 0; overflow: visible;");
  expect(css).toContain(".pui-table-none-body { position: sticky; left: 0; width: min(100%, 100cqi);");
  expect(css).not.toContain(".pui-table-none > td { max-width: 0;");
});

test("Table: строка открывается из любой ячейки и кнопкой, кнопка внутри строки её не открывает", async () => {
  const onRowClick = vi.fn();
  const inner = vi.fn();
  const el = await render(
    <Table
      ariaLabel="Заявки"
      rows={ROWS}
      columns={[...COLUMNS, { title: "Действия", hideTitle: true, cell: () => <button onClick={inner}>Удалить</button> }]}
      rowKey={(row) => row.id}
      onOpen={(row) => onRowClick(row.title)}
    />
  );
  await press(all("td", el)[1]!);
  expect(onRowClick.mock.calls).toEqual([["Ноутбуки"]]);
  const open = byText("tbody button", "Кофе");
  expect(open.getAttribute("type")).toBe("button");
  await press(open);
  expect(onRowClick.mock.calls).toEqual([["Ноутбуки"], ["Кофе"]]);
  await press(byText("tbody button", "Удалить"));
  expect(inner).toHaveBeenCalledTimes(1);
  expect(onRowClick).toHaveBeenCalledTimes(2);
  expect(text(all("th", el)[3]!)).toBe("Действия");
});

test("Table: кнопка строки в первом столбце, который виден и в панели", async () => {
  const el = await render(
    <Table
      ariaLabel="Заявки"
      rows={ROWS}
      columns={[{ title: "Номер", cell: (row) => row.id, hideWhenNarrow: true }, ...COLUMNS]}
      rowKey={(row) => row.id}
      onOpen={() => {}}
    />
  );
  expect(all("tbody button", el).map(text)).toEqual(["Ноутбуки", "Кофе"]);
});

test("Table: в узком месте прячутся только столбцы с hideWhenNarrow, остальные остаются", async () => {
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} />);
  const hidden = (cell: HTMLElement) => cell.classList.contains("pui-hide-in-panel");
  expect(all("th", el).map(hidden)).toEqual([false, false, true]);
  for (const row of all("tbody tr", el)) expect(all("td", row).map(hidden)).toEqual([false, false, true]);
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toMatch(/@container pui \(max-width: 511\.98px\) \{\s*\.pui-hide-in-panel \{ display: none; \}/);
});

test("Table: пока промис идёт, второй раз не открыть, отказ уведомлением", async () => {
  const opening = deferred();
  const onRowClick = vi.fn(() => opening.promise);
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} onOpen={onRowClick} />);
  await press(all("tbody button", el)[0]!);
  await press(all("tbody button", el)[0]!);
  expect(onRowClick).toHaveBeenCalledTimes(1);
  expect(all("tbody tr", el)[0]!.getAttribute("aria-busy")).toBe("true");
  await opening.reject();
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
  expect(all("tbody tr", el)[0]!.getAttribute("aria-busy")).toBeNull();
});

test("Table: ссылка роутера получает ровно одно нажатие, откуда бы его ни сделали", async () => {
  const followed = vi.fn();
  const el = await render(
    <Table
      ariaLabel="Заявки"
      rows={ROWS}
      columns={COLUMNS}
      rowKey={(row) => row.id}
      rowLink={(row) => (
        <a
          href={`#${row.id}`}
          onClick={(event) => {
            event.preventDefault();
            followed(row.id, event.metaKey);
          }}
        />
      )}
    />
  );
  expect(all("tbody a", el).map((a) => a.getAttribute("href"))).toEqual(["#1", "#2"]);
  await press(all("tbody a", el)[0]!);
  await press(all("tbody tr", el)[1]!.lastElementChild!);
  await act(async () => void all("td", el)[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true })));
  expect(followed.mock.calls).toEqual([
    [1, false],
    [2, false],
    [1, true],
  ]);
});

test("Table: обычная ссылка, которая сама ничего не отменяет, тоже нажимается один раз", async () => {
  const followed = vi.fn();
  const el = await render(
    <Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} rowLink={(row) => <a href="#x" onClick={() => followed(row.id)} />} />
  );
  await press(all("tbody a", el)[0]!);
  await press(all("td", el)[1]!);
  expect(followed.mock.calls).toEqual([[1], [1]]);
});

// ---------------------------------------------------------------- Board

type Item = { id: number; title: string; status: string; locked?: boolean };
const ITEMS: Item[] = [
  { id: 1, title: "Ноутбуки", status: "new" },
  { id: 2, title: "Кофе", status: "new" },
  { id: 3, title: "Стулья", status: "done", locked: true },
];
const STATUSES = [
  { id: "new", title: "Новые", tone: "blue" as const },
  { id: "work", title: "В работе" },
  { id: "done", title: "Готово" },
];

interface DeskProps {
  items?: Item[] | undefined;
  onMove?: (item: Item, column: string) => unknown;
  onOpen?: (item: Item) => unknown;
  empty?: ReactNode;
  inner?: () => void;
}

const Desk = ({ inner, ...props }: DeskProps) => (
  <Board
    ariaLabel="Заявки"
    items={"items" in props ? props.items : ITEMS}
    columns={STATUSES}
    columnOf={(item) => item.status}
    itemKey={(item) => item.id}
    card={(item) => <BoardCard title={item.title} end={inner && <button onClick={inner}>Лайк</button>} />}
    canMove={(item) => !item.locked}
    onMove={props.onMove}
    onOpen={props.onOpen}
    empty={props.empty}
  />
);

const where = () => all("section").map((column) => [text($("h3", column)), ...all(".pui-board-title", column).map(text)].join(" "));
const counts = () => all(".pui-board-count").map(text);
const cardOf = (title: string) => {
  const found = all(".pui-board-title").find((el) => text(el) === title)?.closest<HTMLElement>("li");
  assert(found, `нет карточки «${title}»`);
  return found;
};
const column = (title: string) => byText("h3", title).closest<HTMLElement>("section")!;
const said = () => text(all(".pui-board > [role=status]").at(-1)!);

function dragEvent(type: string, data: Record<string, unknown>) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: data });
  return event;
}

async function drag(title: string, to: string) {
  const data = { effectAllowed: "", dropEffect: "", setData: vi.fn() };
  const card = cardOf(title);
  await act(async () => void card.dispatchEvent(dragEvent("dragstart", data)));
  await wait(5);
  const over = dragEvent("dragover", data);
  await act(async () => void column(to).dispatchEvent(over));
  const highlighted = all(".pui-board-target").map((el) => text($("h3", el)));
  if (over.defaultPrevented) await act(async () => void column(to).dispatchEvent(dragEvent("drop", data)));
  await act(async () => void card.dispatchEvent(dragEvent("dragend", data)));
  return { allowed: over.defaultPrevented, highlighted, data };
}

test("Board: колонки, счётчики, загрузка, пусто", async () => {
  const el = await render(<Desk />);
  expect(where()).toEqual(["Новые Ноутбуки Кофе", "В работе", "Готово Стулья"]);
  expect(counts()).toEqual(["2", "0", "1"]);
  expect(all("li[draggable=true]", el)).toHaveLength(0);
  expect(el.querySelector("button")).toBeNull();
  await render(<Desk items={undefined} />);
  expect(where()).toEqual(["Новые", "В работе", "Готово"]);
  expect(counts()).toEqual([]);
  expect(all(".pui-board-blank", el).length).toBeGreaterThan(0);
  expect($("[role=group]", el).getAttribute("aria-busy")).toBe("true");
  expect($("[role=group]", el).getAttribute("aria-label")).toBe("Заявки");
  await render(<Desk items={[]} empty={<p>Заявок нет</p>} />);
  expect(text($(".pui-board", el))).toBe("Заявок нет");
  await render(<Desk items={[]} />);
  expect(counts()).toEqual(["0", "0", "0"]);
});

test("Board: перетаскивание вызывает onMove один раз, карточка стоит на новом месте и остаётся там до новых данных", async () => {
  const moving = deferred();
  const onMove = vi.fn(() => moving.promise);
  await render(<Desk onMove={onMove} />);
  const { highlighted, data } = await drag("Кофе", "В работе");
  expect(highlighted).toEqual(["В работе"]);
  expect(data.setData).toHaveBeenCalledWith("text/plain", "Кофе");
  expect(onMove.mock.calls).toEqual([[ITEMS[1], "work"]]);
  expect(where()).toEqual(["Новые Ноутбуки", "В работе Кофе", "Готово Стулья"]);
  expect(counts()).toEqual(["1", "1", "1"]);
  expect(cardOf("Кофе").getAttribute("aria-busy")).toBe("true");
  expect(cardOf("Кофе").getAttribute("draggable")).toBe("false");
  await drag("Кофе", "Готово");
  expect(onMove).toHaveBeenCalledTimes(1);
  await moving.resolve();
  expect(where()).toEqual(["Новые Ноутбуки", "В работе Кофе", "Готово Стулья"]);
  expect(cardOf("Кофе").getAttribute("aria-busy")).toBeNull();
  expect(said()).toBe("«Кофе» теперь в колонке «В работе»");
  expect(all(".pui-board-target")).toHaveLength(0);
  const items = ITEMS.map((item) => (item.id === 2 ? { ...item, status: "work" } : item));
  await render(<Desk items={items} onMove={onMove} />);
  expect(where()).toEqual(["Новые Ноутбуки", "В работе Кофе", "Готово Стулья"]);
  // дальше место решают данные
  await render(<Desk items={ITEMS} onMove={onMove} />);
  expect(where()).toEqual(["Новые Ноутбуки Кофе", "В работе", "Готово Стулья"]);
});

test("Board: отказ возвращает карточку и показывает уведомление", async () => {
  const moving = deferred();
  await render(<Desk onMove={() => moving.promise} />);
  await drag("Кофе", "Готово");
  expect(where()).toEqual(["Новые Ноутбуки", "В работе", "Готово Кофе Стулья"]);
  await moving.reject();
  expect(where()).toEqual(["Новые Ноутбуки Кофе", "В работе", "Готово Стулья"]);
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
  expect(said()).toBe("");
});

test("Board: коллега переместил карточку раньше, место решают данные", async () => {
  const moving = deferred();
  const onMove = () => moving.promise;
  await render(<Desk onMove={onMove} />);
  await drag("Кофе", "В работе");
  await render(<Desk items={ITEMS.map((item) => (item.id === 2 ? { ...item, status: "done" } : item))} onMove={onMove} />);
  expect(where()).toEqual(["Новые Ноутбуки", "В работе", "Готово Кофе Стулья"]);
  await moving.reject();
  expect(where()).toEqual(["Новые Ноутбуки", "В работе", "Готово Кофе Стулья"]);
});

test("Board: ошибка, брошенная сразу, тоже возвращает карточку", async () => {
  await render(
    <Desk
      onMove={() => {
        throw new Error("нельзя");
      }}
    />
  );
  await drag("Кофе", "Готово");
  expect(where()).toEqual(["Новые Ноутбуки Кофе", "В работе", "Готово Стулья"]);
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
});

test("Board: состояние автора меняется сразу, без промиса", async () => {
  function Screen() {
    const [items, setItems] = useState(ITEMS);
    return <Desk items={items} onMove={(item, status) => setItems((list) => list.map((one) => (one.id === item.id ? { ...one, status } : one)))} />;
  }
  await render(<Screen />);
  await drag("Кофе", "Готово");
  await drag("Кофе", "В работе");
  await drag("Кофе", "Новые");
  expect(where()).toEqual(["Новые Ноутбуки Кофе", "В работе", "Готово Стулья"]);
});

test("Board: в свою колонку и чужим перетаскиванием onMove не зовётся, canMove запрещает", async () => {
  const onMove = vi.fn();
  await render(<Desk onMove={onMove} />);
  const same = await drag("Кофе", "Новые");
  expect(same.highlighted).toEqual([]);
  const locked = await drag("Стулья", "Новые");
  expect(locked.allowed).toBe(false);
  expect(cardOf("Стулья").getAttribute("draggable")).toBe("false");
  expect(cardOf("Стулья").querySelector("button")).toBeNull();
  const over = dragEvent("dragover", {});
  await act(async () => void column("Готово").dispatchEvent(over));
  expect(over.defaultPrevented).toBe(false);
  expect(onMove).not.toHaveBeenCalled();
});

test("Board: меню карточки перемещает, нажатие на меню карточку не открывает", async () => {
  const moving = deferred();
  const onMove = vi.fn(() => moving.promise);
  const onOpen = vi.fn();
  await render(<Desk onMove={onMove} onOpen={onOpen} />);
  await press($("button[aria-label='Переместить']", cardOf("Кофе")));
  await wait(400);
  expect(all("[role=menuitem]").map(text)).toEqual(["В работе", "Готово"]);
  await press(byText("[role=menuitem]", "Готово"));
  await wait(100);
  expect(onMove.mock.calls).toEqual([[ITEMS[1], "done"]]);
  expect(where()).toEqual(["Новые Ноутбуки", "В работе", "Готово Кофе Стулья"]);
  expect(cardOf("Кофе").contains(document.activeElement)).toBe(true);
  await moving.reject();
  await wait(100);
  expect(where()).toEqual(["Новые Ноутбуки Кофе", "В работе", "Готово Стулья"]);
  expect(cardOf("Кофе").contains(document.activeElement)).toBe(true);
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
  expect(onOpen).not.toHaveBeenCalled();
});

test("Board: карточка открывается нажатием, Enter и пробелом, кнопка внутри неё карточку не открывает", async () => {
  const onOpen = vi.fn();
  const inner = vi.fn();
  await render(<Desk onOpen={(item) => onOpen(item.title)} inner={inner} />);
  await press($(".pui-board-title", cardOf("Кофе")));
  const open = $("[role=button]", cardOf("Ноутбуки"));
  expect(open.tabIndex).toBe(0);
  expect(text(document.getElementById(open.getAttribute("aria-labelledby")!)!)).toContain("Ноутбуки");
  await key(open, "Enter");
  await key(open, " ");
  await key(open, "a");
  await press(open);
  expect(onOpen.mock.calls).toEqual([["Кофе"], ["Ноутбуки"], ["Ноутбуки"], ["Ноутбуки"]]);
  await press(byText("button", "Лайк"));
  expect(inner).toHaveBeenCalledTimes(1);
  expect(onOpen).toHaveBeenCalledTimes(4);
});

test("Board: колонка не уже 240, чтобы карточка не сжималась до переносов; лишние колонки уходят в прокрутку вбок", () => {
  const column = Number(/--pui-column: (\d+)px/.exec(readFileSync("src/ui/css/60-data.css", "utf8"))?.[1]);
  assert.equal(column, 240);
});

test("Board: пустая доска, на которую пришли карточки, узнаёт, что шире окна: до прокрутки дойти клавиатурой", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => 350);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("pui-board-scroll") ? 1156 : 350;
  });
  const el = await render(<Desk items={[]} empty={<p>Заявок нет</p>} />);
  expect(el.querySelector(".pui-board-scroll")).toBeNull();
  await render(<Desk />);
  await wait(0);
  const scroll = $(".pui-board-scroll", el);
  expect(scroll.getAttribute("tabindex")).toBe("0");
  expect(scroll.hasAttribute("data-after")).toBe(true);
  expect(readFileSync("src/ui/css/60-data.css", "utf8")).not.toContain(".pui-table-scroll[data-after] { -webkit-mask-image");
  expect(readFileSync("src/ui/css/20-layout.css", "utf8")).toContain(":is(.pui-list-item-end, .pui-list-item-end > .pui-row) > .pui-icon { color: var(--pui-muted-icon); }");
});

test("Board: отказ onOpen уведомлением, второй раз не открыть, пока идёт первый", async () => {
  const opening = deferred();
  const onOpen = vi.fn(() => opening.promise);
  await render(<Desk onOpen={onOpen} />);
  await press(cardOf("Кофе"));
  await press(cardOf("Кофе"));
  expect(onOpen).toHaveBeenCalledTimes(1);
  await opening.reject();
  expect(toasts()).toEqual(["Не получилось. Повторите"]);
});

test("Board: onAdd ставит «+» в строку названия каждой колонки, canAdd выбирает колонки, без onAdd «+» нет", async () => {
  const onAdd = vi.fn();
  const el = await render(
    <Board ariaLabel="Задачи" items={[]} columns={STATUSES} columnOf={(item: Item) => item.status} itemKey={(item) => item.id} card={(item) => <BoardCard title={item.title} />} onAdd={onAdd} addLabel="Новая задача" />
  );
  const adds = all(".pui-board-head .pui-board-add", el);
  expect(adds.map((b) => b.getAttribute("aria-label"))).toEqual(["Новая задача", "Новая задача", "Новая задача"]);
  expect(all(".pui-board-description", el)).toHaveLength(0);
  await press(adds[1]!);
  expect(onAdd).toHaveBeenCalledWith(STATUSES[1]!.id);
  await render(<Desk />);
  expect(all(".pui-board-add")).toHaveLength(0);
  await render(
    <Board ariaLabel="Задачи" items={[]} columns={STATUSES} columnOf={(item: Item) => item.status} itemKey={(item) => item.id} card={(item) => <BoardCard title={item.title} />} onAdd={onAdd} canAdd={(id) => id === STATUSES[0]!.id} />
  );
  expect(all(".pui-board-add").map((b) => b.getAttribute("aria-label"))).toEqual(["Новая карточка"]);
});

test("Board: columnMenu ставит «…» колонки перед «+», пустой список меню не ставит", async () => {
  const renamed = vi.fn();
  await render(
    <Board
      ariaLabel="Задачи"
      items={[]}
      columns={STATUSES}
      columnOf={(item: Item) => item.status}
      itemKey={(item) => item.id}
      card={(item) => <BoardCard title={item.title} />}
      onAdd={() => {}}
      columnMenu={(column) => (column.id === STATUSES[2]!.id ? [] : [{ label: "Изменить", onSelect: () => renamed(column.id) }])}
    />
  );
  const tools = all(".pui-board-tools");
  expect(tools.map((t) => all("button", t).map((b) => b.getAttribute("aria-label")))).toEqual([
    [`Этап «${STATUSES[0]!.title}»`, "Новая карточка"],
    [`Этап «${STATUSES[1]!.title}»`, "Новая карточка"],
    ["Новая карточка"],
  ]);
});

test("BoardCard: подзаголовок под названием, счётчики со значком перед end, подпись для диктора", async () => {
  await render(<BoardCard title="Кофейни «Зерно»" description="Мария Белова" />);
  expect(text($(".pui-board-item .pui-board-description"))).toBe("Мария Белова");
  const el = await render(
    <BoardCard
      title="Ноутбук"
      counters={[
        { icon: "message-circle", value: 3, label: "Комментарии" },
        { icon: "paperclip", label: "Приложен счёт" },
      ]}
      end={<span className="who">МБ</span>}
    />
  );
  const end = $(".pui-board-end", el);
  expect(all(".pui-board-counter", end).map(text)).toEqual(["Комментарии: 3", "Приложен счёт"]);
  expect(end.lastElementChild!.className).toBe("who");
  await render(<BoardCard title="Письмо" meta="#140" counters={[]} />);
  expect(text($(".pui-board-foot"))).toBe("#140");
});

test("BarList: start вместо значка перед названием", async () => {
  const el = await render(<BarList ariaLabel="Исполнители" items={[{ label: "Мария Белова", value: 4, start: <i className="face" />, icon: "check" }]} />);
  expect(all(".pui-bar-list-label > .face", el)).toHaveLength(1);
  expect(all(".pui-bar-list-label > .pui-icon", el)).toHaveLength(0);
});

test("Table: sortBy делает заголовок кнопкой, aria-sort и стрелка по порядку, повтор меняет направление", async () => {
  const onSortChange = vi.fn();
  const columns = [
    { title: "Заявка", cell: (row: Row) => row.title, sortBy: "title" },
    { title: "Сумма", cell: (row: Row) => row.sum, align: "right" as const, sortBy: "sum" },
    { title: "Срок", cell: () => "" },
    { title: "Действия", hideTitle: true, cell: () => "", sortBy: "none" },
  ];
  const table = (sort?: { by: string; direction: "asc" | "desc" }) => (
    <Table ariaLabel="Заявки" rows={ROWS} columns={columns} rowKey={(row) => row.id} sort={sort} onSortChange={onSortChange} />
  );
  const el = await render(table());
  const ths = all("th", el);
  expect(ths.map((th) => th.getAttribute("aria-sort"))).toEqual(["none", "none", null, null]);
  expect(all("th button", el).map(text)).toEqual(["Заявка", "Сумма"]);
  await press(byText("th button", "Сумма"));
  expect(onSortChange).toHaveBeenLastCalledWith({ by: "sum", direction: "asc" });
  await render(table({ by: "sum", direction: "asc" }));
  expect(all("th", el)[1]!.getAttribute("aria-sort")).toBe("ascending");
  expect(all("th", el)[0]!.getAttribute("aria-sort")).toBe("none");
  expect(byText("th button", "Сумма").dataset.sorted).toBe("asc");
  await press(byText("th button", "Сумма"));
  expect(onSortChange).toHaveBeenLastCalledWith({ by: "sum", direction: "desc" });
  await render(table({ by: "sum", direction: "desc" }));
  expect(all("th", el)[1]!.getAttribute("aria-sort")).toBe("descending");
  await press(byText("th button", "Заявка"));
  expect(onSortChange).toHaveBeenLastCalledWith({ by: "title", direction: "asc" });
});

test("Table: промис сортировки занимает заголовок, отказ уведомлением; без onSortChange заголовок обычный", async () => {
  const wait = deferred();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const columns = [{ title: "Заявка", cell: (row: Row) => row.title, sortBy: "title" }];
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={columns} rowKey={(row) => row.id} onSortChange={() => wait.promise} />);
  await press($("th button", el));
  expect($("th button", el).getAttribute("aria-busy")).toBe("true");
  await wait.resolve();
  expect($("th button", el).getAttribute("aria-busy")).toBeNull();
  await render(<Table ariaLabel="Заявки" rows={ROWS} columns={columns} rowKey={(row) => row.id} />);
  expect(el.querySelector("th button")).toBeNull();
  expect(el.querySelector("th")!.hasAttribute("aria-sort")).toBe(false);
  expect(warn.mock.calls.flat().join(" ")).toContain("sortBy");
});

test("Table: флажки выбора в первой ячейке, флажок шапки отмечен при любой отметке и снимает всё, строка с кнопкой не открывается флажком", async () => {
  const onSelectedChange = vi.fn();
  const onRowClick = vi.fn();
  const table = (selected: number[], rows: readonly Row[] | undefined | "loading" = ROWS) => (
    <Table
      ariaLabel="Заявки"
      rows={rows === "loading" ? undefined : rows}
      columns={COLUMNS}
      rowKey={(row) => row.id}
      selected={selected}
      onSelectedChange={onSelectedChange}
      selectLabel={(row) => `Выбрать ${row.title}`}
      onOpen={onRowClick}
    />
  );
  const el = await render(table([]));
  expect($(".pui-table", el).classList.contains("pui-table-selectable")).toBe(true);
  // Отдельного столбца нет: флажок в первой ячейке перед её содержимым
  expect(all("th", el)).toHaveLength(COLUMNS.length);
  expect(all("tbody tr:first-child td", el)).toHaveLength(COLUMNS.length);
  const head = () => $<HTMLInputElement>("thead input[type=checkbox]", el);
  expect(head().closest("th")).toBe(all("th", el)[0]!);
  expect(text($("th .pui-table-lead", el))).toBe("Выбрать все строкиЗаявка");
  expect(text(head().labels![0]!)).toBe("Выбрать все строки");
  expect(all("tbody input[type=checkbox]", el)).toHaveLength(2);
  expect(all("tbody input[type=checkbox]", el).map((box) => box.closest("td")!.classList.contains("pui-table-first"))).toEqual([true, true]);
  expect(all("tbody .pui-table-lead > .pui-table-open", el).map(text)).toEqual(["Ноутбуки", "Кофе"]);
  expect(all("tbody label", el).map(text)).toEqual(["Выбрать Ноутбуки", "Выбрать Кофе"]);
  await press(all("tbody input[type=checkbox]", el)[1]!);
  expect(onSelectedChange).toHaveBeenLastCalledWith([2]);
  expect(onRowClick).not.toHaveBeenCalled();
  // Часть отмечена: флажок шапки просто отмечен, без черты, нажатие снимает всё
  await render(table([2]));
  expect(head().indeterminate).toBe(false);
  expect(head().checked).toBe(true);
  // Пока отмечено, заголовок первого столбца говорит сколько, цветом текста
  expect(text($("th .pui-table-picked", el))).toBe("1 строка");
  expect(all("tbody tr", el).map((row) => row.hasAttribute("data-selected"))).toEqual([false, true]);
  await press(head());
  expect(onSelectedChange).toHaveBeenLastCalledWith([]);
  await render(table([1, 2]));
  expect(head().checked).toBe(true);
  expect(text($("th .pui-table-picked", el))).toBe("2 строки");
  await press(head());
  expect(onSelectedChange).toHaveBeenLastCalledWith([]);
  await render(table([]));
  expect(head().checked).toBe(false);
  expect(el.querySelector(".pui-table-picked")).toBeNull();
  expect(text($("th .pui-table-lead", el))).toBe("Выбрать все строкиЗаявка");
  await press(head());
  expect(onSelectedChange).toHaveBeenLastCalledWith([1, 2]);
  // Ключи строк, которых на экране нет, «Выбрать все» и снятие не трогают
  await render(table([9]));
  expect(head().checked).toBe(false);
  expect(el.querySelector(".pui-table-picked")).toBeNull();
  await press(head());
  expect(onSelectedChange).toHaveBeenLastCalledWith([9, 1, 2]);
  await render(table([9, 1]));
  // Число всех отмеченных, и тех, что не на экране: с ними работают действия над отмеченным
  expect(text($("th .pui-table-picked", el))).toBe("2 строки");
  await press(head());
  expect(onSelectedChange).toHaveBeenLastCalledWith([9]);
  // Загрузка и пусто: столбцов столько же, выбрать нечего
  await render(table([], "loading"));
  expect(all("tbody tr:first-child td", el)).toHaveLength(COLUMNS.length);
  expect(head().disabled).toBe(true);
  await render(table([], []));
  expect($("tbody td", el).getAttribute("colspan")).toBe(String(COLUMNS.length));
  expect(head().disabled).toBe(true);
});

test("Table: с выбором строк флажки всегда в первом столбце, и hideWhenNarrow его не прячет; без выбора прячет; без кнопки строки содержимое после флажка", async () => {
  const columns = [
    { title: "Заявка", cell: (row: Row) => row.title, width: 200, hideWhenNarrow: true },
    { title: "Номер", cell: (row: Row) => String(row.id), hideWhenNarrow: true },
    { title: "Сумма", cell: (row: Row) => String(row.id) },
  ];
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={columns} rowKey={(row) => row.id} selected={[]} onSelectedChange={() => {}} onOpen={() => {}} />);
  const ths = all("th", el);
  expect(ths[0]!.querySelector("input")).not.toBeNull();
  expect(ths.map((th) => th.classList.contains("pui-hide-in-panel"))).toEqual([false, true, false]);
  expect(ths[0]!.classList.contains("pui-table-picks")).toBe(true);
  expect(ths[0]!.classList.contains("pui-table-first")).toBe(true);
  // Кнопка строки там же, где флажки: в первом столбце
  expect(all("tbody tr:first-child td", el)[0]!.querySelector(".pui-table-open")).not.toBeNull();
  await render(<Table ariaLabel="Заявки" rows={ROWS} columns={columns} rowKey={(row) => row.id} />);
  expect(all("th", el).map((th) => th.classList.contains("pui-hide-in-panel"))).toEqual([true, true, false]);
  await render(<Table ariaLabel="Заявки" rows={ROWS} columns={columns.slice(0, 2)} rowKey={(row) => row.id} selected={[]} onSelectedChange={() => {}} />);
  expect(text($("tbody tr:first-child .pui-table-lead > .pui-table-lead-text", el))).toBe("Ноутбуки");
});

test("Table: свой заголовок отмеченных строк", async () => {
  const el = await render(
    <Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} selected={[1, 2]} onSelectedChange={() => {}} selectedTitle={(count) => `Заявок: ${count}`} />
  );
  expect(text($("th .pui-table-picked", el))).toBe("Заявок: 2");
});

test("Table: selected без onSelectedChange предупреждает и флажков нет; maxHeight ограничивает высоту", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} selected={[1]} maxHeight={240} />);
  expect(el.querySelector("input[type=checkbox]")).toBeNull();
  expect(warn.mock.calls.flat().join(" ")).toContain("selected");
  expect($(".pui-table", el).style.maxHeight).toBe("240px");
  expect($(".pui-table", el).style.getPropertyValue("--pui-table-rows")).toBe("2");
  await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} maxHeight="50vh" style={{ margin: 1 }} />);
  expect($(".pui-table", el).style.maxHeight).toBe("50vh");
  expect($(".pui-table", el).style.margin).toBe("1px");
  expect($(".pui-table", el).style.getPropertyValue("--pui-table-rows")).toBe("2");
});

test("Table экраном: высота по строкам, заготовке и пустому, правило занимает оставшуюся высоту колонки", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const rows = (value: Row[] | undefined, more = false) => (
    <Table ariaLabel="Заявки" rows={value} columns={COLUMNS} rowKey={(row) => row.id} hasMore={more} onLoadMore={() => {}} />
  );
  const el = await render(rows(undefined));
  const height = () => $(".pui-table", el).style.getPropertyValue("--pui-table-rows");
  expect(height()).toBe("3");
  await render(rows(ROWS));
  expect(height()).toBe("2");
  await render(rows(ROWS, true));
  expect(height()).toBe("3");
  await render(rows([]));
  expect(height()).toBe("5");
  vi.unstubAllGlobals();
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const screen =
    ".pui-page:not(.pui-page-inside) > .pui-page-body > .pui-page-full:has(> .pui-table:last-child, > .pui-table + .pui-pagination:last-child):not(:has(> :not(.pui-toolbar, .pui-heading, .pui-tabs, .pui-banner, .pui-table, .pui-pagination)))";
  expect(css).toContain(`${screen} { flex: 1 1 0; min-height: 0; padding-bottom: 0; }`);
  expect(css).toContain(`${screen}::after { flex: none; height: var(--pui-gutter); margin-top: calc(-1 * var(--pui-gutter)); content: ""; }`);
  expect(css).toContain(`${screen} > .pui-table { flex-shrink: 1; min-height: min(240px, calc(51px + var(--pui-table-rows, 3) * 45px)); }`);
});

/** Наблюдатель, который сразу видит конец: продолжение просится само */
class SeenObserver {
  constructor(readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
  open = false;
  observe() {
    this.open = true;
    queueMicrotask(() => this.open && this.callback([{ isIntersecting: true }]));
  }
  disconnect() {
    this.open = false;
  }
}

test("Table: hasMore ставит последней строку-заготовку во все столбцы, она просит продолжение сама", async () => {
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  const load = deferred();
  const onLoadMore = vi.fn(() => load.promise);
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} hasMore onLoadMore={onLoadMore} />);
  await wait(10);
  const more = $("tbody > tr:last-child", el);
  expect(more.matches(".pui-table-more[aria-hidden=true]")).toBe(true);
  expect($("td", more).getAttribute("colspan")).toBe("3");
  expect(all("td", more)).toHaveLength(1);
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  expect($("table", el).getAttribute("aria-busy")).toBe("true");
  await load.resolve();
  expect($("table", el).getAttribute("aria-busy")).toBeNull();
  vi.unstubAllGlobals();
});

test("Table: пока useQuery с новым limit отдаёт undefined, прежние строки и выбор стоят, последней заготовка", async () => {
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  const onLoadMore = vi.fn();
  let answer: () => void = () => {};
  function App() {
    const [limit, setLimit] = useState(2);
    const [loaded, setLoaded] = useState(2);
    answer = () => setLoaded(limit);
    const rows = loaded === limit ? [...ROWS, ...ROWS.map((row) => ({ ...row, id: row.id + 10 }))].slice(0, limit) : undefined;
    return (
      <Table
        ariaLabel="Заявки"
        rows={rows}
        columns={COLUMNS}
        rowKey={(row) => row.id}
        selected={[1]}
        onSelectedChange={() => {}}
        hasMore={rows ? true : undefined}
        onLoadMore={() => (onLoadMore(), setLimit(limit + 2))}
      />
    );
  }
  const el = await render(<App />);
  await wait(10);
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  // Не три заготовки во всю таблицу, а прежние две строки с отметкой и заготовка последней: таблица не короче
  const body = all("tbody > tr", el);
  expect(body).toHaveLength(3);
  expect(body[0]!.getAttribute("data-selected")).toBe("true");
  expect(el.querySelectorAll(".pui-table-wait")).toHaveLength(0);
  expect(body[2]!.matches(".pui-table-more[aria-hidden=true]")).toBe(true);
  expect($("table", el).getAttribute("aria-busy")).toBe("true");
  expect($(".pui-table", el).style.getPropertyValue("--pui-table-rows")).toBe("3");
  await wait(10);
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  vi.stubGlobal("IntersectionObserver", undefined);
  await act(async () => answer());
  expect(all("tbody > tr:not(.pui-table-more)", el)).toHaveLength(4);
  expect($("table", el).getAttribute("aria-busy")).toBeNull();
  vi.unstubAllGlobals();
});

test("Table: more=\"button\" строкой «Показать ещё», она не открывает строку и без флажка; отказ строкой с ролью alert", async () => {
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  const onRowClick = vi.fn();
  const load = deferred();
  const onLoadMore = vi.fn(() => load.promise);
  const el = await render(
    <Table
      ariaLabel="Заявки"
      rows={ROWS}
      columns={COLUMNS}
      rowKey={(row) => row.id}
      onOpen={onRowClick}
      selected={[]}
      onSelectedChange={() => {}}
      hasMore
      onLoadMore={onLoadMore}
      more="button"
    />
  );
  await wait(10);
  expect(onLoadMore).not.toHaveBeenCalled();
  const row = $("tbody > tr.pui-table-more", el);
  expect(row.querySelector("input[type=checkbox]")).toBeNull();
  expect(row.querySelector(".pui-table-open")).toBeNull();
  await press($(".pui-more-button", row));
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  expect(onRowClick).not.toHaveBeenCalled();
  expect($("table", el).getAttribute("aria-busy")).toBe("true");
  // Пока ждём, строка та же: подпись и кружок, кнопка занята
  const busy = $<HTMLButtonElement>("tbody > tr.pui-table-more:last-child .pui-more-button", el);
  expect(busy.disabled).toBe(true);
  expect(busy.querySelector(".pui-spinner")).not.toBeNull();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await load.reject();
  const alert = $("tbody > tr.pui-table-more [role=alert]", el);
  expect(text(alert)).toBe("Не удалось загрузить списокПовторить");
  expect(toasts()).toEqual([]);
  expect($("table", el).getAttribute("aria-busy")).toBeNull();
  vi.unstubAllGlobals();
});

test("Table: selectedActions справа в шапке первого столбца, пока отмечена хоть одна строка", async () => {
  const remove = vi.fn();
  const onSelectedChange = vi.fn();
  const onSortChange = vi.fn();
  const columns = [{ ...COLUMNS[0]!, sortBy: "title" }, ...COLUMNS.slice(1)];
  const table = (selected: number[]) => (
    <Table
      ariaLabel="Заявки"
      rows={ROWS}
      columns={columns}
      rowKey={(row) => row.id}
      selected={selected}
      onSelectedChange={onSelectedChange}
      onSortChange={onSortChange}
      selectedActions={<IconButton icon="trash" label="Удалить" onClick={remove} />}
    />
  );
  const el = await render(table([1, 2]));
  const group = $("th .pui-table-lead > .pui-table-picked-actions[role=group][aria-label='Действия с отмеченными строками']", el);
  expect(group.previousElementSibling?.classList.contains("pui-table-picked")).toBe(true);
  await press($("[aria-label=Удалить]", group));
  expect(remove).toHaveBeenCalledTimes(1);
  expect(onSelectedChange).not.toHaveBeenCalled();
  expect(onSortChange).not.toHaveBeenCalled();
  await render(table([]));
  expect(el.querySelector(".pui-table-picked-actions")).toBeNull();
  // Без отметки в шапке кнопка сортировки, и группа не внутри неё
  expect(el.querySelector(".pui-table-sort .pui-table-picked-actions")).toBeNull();
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toContain(".pui-table-lead > .pui-table-picked-actions { flex: none; margin-left: auto; margin-right: -8px; }");
});

test("Table: продолжение в CSS: наведение не красит заготовку, прокрутка не держится за неё, перелив с оттенком основного цвета", () => {
  const css = readFileSync("src/ui/css/60-data.css", "utf8");
  expect(css).toMatch(/@media \(hover: hover\) \{\s*\.pui-table tbody > tr:not\(\.pui-table-wait, \.pui-table-none, \.pui-table-more\):hover/);
  expect(css).not.toContain(".pui-table-wait:hover > td");
  expect(css).toMatch(/\.pui-table-scroll \{[^}]*overflow-anchor: none;/);
  expect(css).toContain(".pui-table .pui-table-more > td { height: 44px; max-width: none; padding: 0; overflow: visible; }");
  expect(css).toContain("linear-gradient(to right, var(--pui-button-accent), color-mix(in oklab, var(--pachca-primary) 5%, transparent), var(--pui-button-accent))");
});

test("Table: rowActions ставит в первую ячейку значки двух действий и «…», нажатие на них строку не открывает", async () => {
  const open = vi.fn();
  const edit = vi.fn();
  const el = await render(
    <Table
      ariaLabel="Заявки"
      rows={ROWS.slice(0, 1)}
      columns={COLUMNS}
      rowKey={(row) => row.id}
      onOpen={open}
      rowActions={() => [
        { label: "Изменить", icon: "edit", onSelect: edit },
        { label: "Скопировать ссылку", icon: "link" },
        { label: "В архив", icon: "archive" },
        "divider",
        { label: "Удалить", icon: "trash", danger: true },
      ]}
    />
  );
  const actions = el.querySelector("tbody td .pui-table-actions")!;
  expect([...actions.querySelectorAll("button")].map((button) => button.getAttribute("aria-label"))).toEqual(["Изменить", "Скопировать ссылку", "Действия"]);
  await act(async () => actions.querySelector<HTMLButtonElement>('[aria-label="Изменить"]')!.click());
  expect(edit).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
});

test("Table: ширину столбца тянут за край заголовка: пишется в col, раскладка фиксированная, уже 55 не становится, остаток забирает последний", async () => {
  const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} />);
  const heads = [...el.querySelectorAll("th")];
  heads.forEach((head) => Object.defineProperty(head, "offsetWidth", { configurable: true, value: 200 }));
  Object.defineProperty(el.querySelector(".pui-table-scroll")!, "clientWidth", { configurable: true, value: 200 * heads.length });
  const table = el.querySelector("table")!;
  const widths = () => [...el.querySelectorAll("col")].map((col) => col.style.width);
  const handle = heads[0]!.querySelector(".pui-table-resize")!;
  expect(handle.getAttribute("aria-hidden")).toBe("true");
  const pointer = (type: string, clientX: number) => act(async () => handle.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 })));
  await pointer("pointerdown", 300);
  expect(table.style.tableLayout).toBe("");
  await pointer("pointermove", 240);
  expect([table.style.tableLayout, table.style.width]).toEqual(["fixed", "1px"]);
  const middle = Array<string>(heads.length - 2).fill("200px");
  expect(widths()).toEqual(["140px", ...middle, "260px"]);
  await pointer("pointermove", 340);
  expect(widths()).toEqual(["240px", ...middle, "200px"]);
  await pointer("pointermove", 0);
  expect(widths()[0]).toBe("55px");
  await pointer("pointerup", 0);
  await pointer("pointermove", 500);
  expect(widths()[0]).toBe("55px");
});

test("Table: после смены ширины столбца остаток забирает последний видимый, и заново, когда таблица стала шире", async () => {
  const observers: { target?: Element; run: () => void }[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      own: { target?: Element; run: () => void };
      constructor(run: () => void) {
        observers.push((this.own = { run }));
      }
      observe(target: Element) {
        this.own.target ??= target;
      }
      disconnect() {}
    }
  );
  try {
    const el = await render(<Table ariaLabel="Заявки" rows={ROWS} columns={COLUMNS} rowKey={(row) => row.id} />);
    const heads = [...el.querySelectorAll("th")];
    // Последний столбец спрятан: таблица узкая
    heads.forEach((head, index) => Object.defineProperty(head, "offsetWidth", { configurable: true, value: index === heads.length - 1 ? 0 : 200 }));
    const scroll = el.querySelector(".pui-table-scroll")!;
    const room = (value: number) => Object.defineProperty(scroll, "clientWidth", { configurable: true, value });
    room(200 * (heads.length - 1));
    const handle = heads[0]!.querySelector(".pui-table-resize")!;
    const pointer = (type: string, clientX: number) => act(async () => handle.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 })));
    const lastSeen = () => [...el.querySelectorAll("col")].at(-2)!.style.width;
    await pointer("pointerdown", 300);
    await pointer("pointermove", 200);
    await pointer("pointerup", 200);
    expect(lastSeen()).toBe("300px");
    room(200 * (heads.length - 1) + 150);
    await act(async () => observers.filter((one) => one.target === scroll).forEach((one) => one.run()));
    expect(lastSeen()).toBe("450px");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("Poll: доли от total, свой вариант отмечен и повторно не выбирается, после конца опроса выбрать нельзя", async () => {
  const chosen = vi.fn();
  const options = [
    { value: 1, label: "Склад", votes: 3, voters: [{ name: "Мария Белова" }] },
    { value: 2, label: "Отчёты", votes: 1 },
  ];
  await render(<Poll ariaLabel="Что первым" options={options} value={1} total={4} onChange={chosen} />);
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".pui-poll-option")];
  expect(buttons.map((b) => b.querySelector(".pui-poll-percent")!.textContent)).toEqual(["75%", "25%"]);
  expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
  expect(buttons[0]!.textContent).toContain("Ваш голос");
  await act(async () => buttons[0]!.click());
  await act(async () => buttons[1]!.click());
  expect(chosen.mock.calls).toEqual([[2]]);
  await render(<Poll ariaLabel="Что первым" options={options} disabled onChange={chosen} />);
  expect([...document.querySelectorAll<HTMLButtonElement>(".pui-poll-option")].every((b) => b.disabled)).toBe(true);
});

const keyDown = (el: Element, key: string) => act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const type = (input: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

test("Poll с несколькими ответами: отмеченное уходит кнопкой, пока итоги скрыты, долей и аватаров нет", async () => {
  const chosen = vi.fn();
  const options = [
    { value: 1, label: "Лофт", votes: 2, voters: [{ name: "Мария Белова" }] },
    { value: 2, label: "База", votes: 1 },
  ];
  await render(<Poll multiple ariaLabel="Где" results={false} options={options} value={[]} onChange={chosen} />);
  expect(all(".pui-poll-percent, .pui-poll-bar, .pui-poll-voters, .pui-poll-count")).toEqual([]);
  // Кнопка на месте сразу, но без отмеченного не нажимается: экран не прыгает после первого нажатия
  expect($<HTMLButtonElement>(".pui-button").disabled).toBe(true);
  const [loft, base] = all(".pui-poll-option");
  await act(async () => loft!.click());
  await act(async () => base!.click());
  expect(chosen).not.toHaveBeenCalled();
  await act(async () => byText(".pui-button", "Проголосовать").click());
  expect(chosen.mock.calls).toEqual([[[1, 2]]]);
  await render(<Poll multiple ariaLabel="Где" options={options} value={[1, 2]} onChange={chosen} />);
  expect(all(".pui-button")).toEqual([]);
  await act(async () => base!.click());
  expect(text($(".pui-button"))).toBe("Изменить голос");
});

test("Poll с confirm: один ответ отмечают и отправляют кнопкой, у завершённого опроса без голоса кружков нет", async () => {
  const chosen = vi.fn();
  const options = [
    { value: "a", label: "Да", votes: 2 },
    { value: "b", label: "Нет", votes: 0 },
  ];
  await render(<Poll confirm ariaLabel="Идём" results={false} options={options} onChange={chosen} />);
  const send = () => $<HTMLButtonElement>(".pui-button");
  expect(send().disabled).toBe(true);
  await act(async () => all(".pui-poll-option")[1]!.click());
  expect(chosen).not.toHaveBeenCalled();
  expect(all(".pui-poll-option").map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
  await act(async () => send().click());
  expect(chosen.mock.calls).toEqual([["b"]]);
  await render(<Poll ariaLabel="Идём" disabled options={options} onChange={chosen} />);
  expect(all(".pui-poll-mark")).toEqual([]);
  // Аватаров нет: справа число голосов словами, у варианта без голосов его нет
  expect(all(".pui-poll-count").map(text)).toEqual(["2 голоса"]);
});

test("Poll: лидеры и верный ответ отмечены, свой вариант добавляют Enter, картинка стоит в строке, а когда она у каждого варианта, они плиткой", async () => {
  const add = vi.fn();
  const options = [
    { value: 1, label: "2017", votes: 1, correct: false },
    { value: 2, label: "", image: "/a.png", votes: 3, correct: true },
  ];
  await render(<Poll ariaLabel="Год" leaders options={options} value={1} onChange={() => {}} onAdd={add} />);
  expect($(".pui-poll-options").className).not.toContain("pui-poll-tiles");
  expect(all(".pui-poll-option").map((b) => [b.dataset.leader, b.dataset.right, b.dataset.wrong])).toEqual([
    [undefined, undefined, "true"],
    ["true", "true", undefined],
  ]);
  expect($(".pui-poll-thumb").getAttribute("aria-label")).toBe("Открыть картинку: Вариант 2");
  // У викторины нет ни кубка, ни значка у названия: верный ответ зелёный, диктору он назван словами
  expect(all(".pui-poll-verdict")).toEqual([]);
  expect(text(all(".pui-poll-option")[0]!)).toContain("Ваш голос, неверно");
  expect(text(all(".pui-poll-option")[1]!)).toContain("Правильный ответ");
  expect(all(".pui-poll-option .pui-hidden").map(text)).toEqual(["Ваш голос, неверно", "Правильный ответ"]);
  const own = $<HTMLInputElement>(".pui-poll-add input");
  await type(own, "  2021 ");
  await keyDown(own, "Enter");
  expect(add.mock.calls).toEqual([["2021"]]);
  expect(own.value).toBe("");

  const places = [
    { value: 1, label: "Лофт", image: "/a.png", votes: 2 },
    { value: 2, label: "", image: "/b.png", votes: 1 },
  ];
  await render(<Poll ariaLabel="Где" leaders disabled options={places} onChange={() => {}} />);
  expect($(".pui-poll-options").className).toContain("pui-poll-tiles");
  // Опрос идёт: отметка плитки лежит на картинке, а не в строке с названием
  await render(<Poll ariaLabel="Где" multiple results={false} value={[1]} options={places} onChange={() => {}} />);
  expect(all(".pui-poll-card > .pui-poll-mark-over")).toHaveLength(2);
  expect(all(".pui-poll-card .pui-poll-line .pui-poll-mark")).toEqual([]);
  await render(<Poll ariaLabel="Где" leaders disabled options={places} onChange={() => {}} />);
  expect(all(".pui-poll-image").map((img) => (img as HTMLImageElement).alt)).toEqual(["Лофт", "Вариант 2"]);
  expect(all(".pui-poll-zoom")[1]!.getAttribute("aria-label")).toBe("Открыть картинку: Вариант 2");
  expect(all(".pui-poll-trophy")).toHaveLength(1);
  await render(<Poll ariaLabel="Где" layout="rows" disabled options={places} onChange={() => {}} />);
  expect(all(".pui-poll-thumb")).toHaveLength(2);
});

test("ListInput colors: у строки кружок цвета со стрелкой, по нажатию ColorPicker с цветами тегов, выбор меняет color и закрывает, новая строка берёт следующий", async () => {
  let last: readonly ListInputItem[] = [];
  function Own() {
    const [value, setValue] = useState<ListInputItem[]>([{ id: "a", label: "Новые", color: "#E83A30" }]);
    last = value;
    return <ListInput label="Этапы" colors min={1} addLabel="Добавить этап" value={value} onChange={setValue} />;
  }
  await render(<Own />);
  const trigger = $(".pui-options-tone");
  expect(trigger.getAttribute("aria-label")).toBe("Цвет: вариант 1, Красный");
  await press(trigger);
  const swatches = all(".pui-colors-swatch");
  expect(swatches).toHaveLength(17);
  expect(swatches.find((b) => b.getAttribute("aria-checked") === "true")!.getAttribute("aria-label")).toBe("Красный");
  await press(swatches[2]!);
  expect(last).toEqual([{ id: "a", label: "Новые", color: "#54D169" }]);
  expect(all(".pui-colors-swatch")).toHaveLength(0);
  expect(text($(".pui-options-add"))).toBe("Добавить этап");
  await press($(".pui-options-add"));
  expect(last[1]!.color).toBe("#FFA84F");
});

test("ListInput fixed: сохранённая строка текстом с точкой цвета, без поля и выбора цвета, но с ручкой и крестиком", async () => {
  const onChange = vi.fn();
  await render(<ListInput label="Этапы" colors min={1} value={[{ id: "a", label: "Новые", color: "#E83A30", fixed: true }, { id: "b", label: "", color: "#029CF5" }]} onChange={onChange} />);
  const rows = all(".pui-options-row");
  expect(text($(".pui-options-fixed", rows[0]))).toBe("Новые");
  expect(rows[0]!.querySelector<HTMLElement>(".pui-options-fixed .pui-dot")!.style.getPropertyValue("--pui-own")).toBe("#E83A30");
  expect(rows[0]!.querySelector("textarea, .pui-options-tone")).toBeNull();
  expect(rows[0]!.querySelector(".pui-options-grip")).not.toBeNull();
  expect(rows[0]!.querySelector('[aria-label^="Убрать"]')).not.toBeNull();
  expect(rows[1]!.querySelector("textarea.pui-options-input")).not.toBeNull();
  expect(rows[1]!.querySelector(".pui-options-tone")).not.toBeNull();
});

test("ListInput: две пустые строки из [], Enter ведёт в пустую строку ниже или добавляет новую, стрелки на значке переставляют", async () => {
  let last: readonly ListInputItem[] = [];
  function Own() {
    const [value, setValue] = useState<ListInputItem[]>([]);
    last = value;
    return <ListInput label="Варианты" required max={3} value={value} onChange={setValue} />;
  }
  await render(<Own />);
  const inputs = () => all(".pui-options-row textarea.pui-options-input") as HTMLTextAreaElement[];
  const remove = () => all('[aria-label^="Убрать"]') as HTMLButtonElement[];
  expect(inputs()).toHaveLength(2);
  expect(remove().every((b) => b.disabled)).toBe(true);
  expect(inputs()[0]!.validationMessage).toBe("Нужно вариантов: не меньше 2");
  expect(text($(".pui-options-add"))).toBe("Добавить вариант");
  await type(inputs()[0]!, "Пицца");
  await keyDown(inputs()[0]!, "Enter");
  expect(inputs()).toHaveLength(2); // пустая строка ниже уже была
  expect(document.activeElement).toBe(inputs()[1]);
  await type(inputs()[1]!, "пицца");
  expect(inputs()[1]!.validationMessage).toBe("Такой вариант уже есть");
  await type(inputs()[1]!, "Суши");
  await keyDown(inputs()[1]!, "Enter");
  expect(inputs()).toHaveLength(3);
  expect(document.activeElement).toBe(inputs()[2]);
  expect(all(".pui-options-add")).toEqual([]); // предел в три варианта
  await keyDown(all(".pui-options-grip")[1]!, "ArrowUp");
  expect(last.map((o) => o.label)).toEqual(["Суши", "Пицца", ""]);
  await act(async () => remove()[2]!.click());
  expect(last.map((o) => o.label)).toEqual(["Суши", "Пицца"]);
});

test("ListInput: список из буфера встаёт по варианту на строку, без маркеров и повторов, лишнее не помещается", async () => {
  let last: readonly ListInputItem[] = [];
  function Own() {
    const [value, setValue] = useState<ListInputItem[]>([]);
    last = value;
    return <ListInput label="Варианты" required max={5} maxLength={10} value={value} onChange={setValue} />;
  }
  await render(<Own />);
  const inputs = () => all(".pui-options-row textarea.pui-options-input") as HTMLTextAreaElement[];
  const paste = async (input: HTMLTextAreaElement, text: string) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { files: [], getData: () => text } });
    await act(async () => void input.dispatchEvent(event));
    return event.defaultPrevented;
  };
  // Одна строка вставляется как обычный текст: поле её не трогает
  expect(await paste(inputs()[0]!, "Пицца")).toBe(false);
  expect(last).toEqual([]);
  // Маркеры и номера убраны, пустые строки и повтор пропущены, длинная строка обрезана по maxLength
  expect(await paste(inputs()[0]!, "- Пицца\n\n2) Суши\r\n• пицца\nОчень длинный вариант")).toBe(true);
  expect(last.map((o) => o.label)).toEqual(["Пицца", "Суши", "Очень длин"]);
  expect(document.activeElement).toBe(inputs()[2]);
  // В заполненной строке список встаёт следом за ней, а что не влезло в max, названо под полем
  expect(await paste(inputs()[0]!, "Бургеры\nПаста\nРамен\nПлов")).toBe(true);
  expect(last.map((o) => o.label)).toEqual(["Пицца", "Бургеры", "Паста", "Суши", "Очень длин"]);
  expect(text($(".pui-field-error"))).toBe("Вариантов не больше 5: из списка не поместилось 2");
  // Следующая правка отказ снимает
  await type(inputs()[4]!, "Вок");
  expect(all(".pui-field-error")).toEqual([]);
});

test("ListInput с mark: форма не уйдёт, пока правильный ответ не отмечен", async () => {
  function Own() {
    const [value, setValue] = useState<ListInputItem[]>([
      { id: "a", label: "2017" },
      { id: "b", label: "2019" },
    ]);
    return <ListInput label="Варианты" required correct="one" value={value} onChange={setValue} />;
  }
  await render(<Own />);
  const inputs = () => all(".pui-options-row textarea.pui-options-input") as HTMLTextAreaElement[];
  expect(inputs().map((input) => input.validationMessage)).toEqual(["Отметьте правильный ответ", ""]);
  await act(async () => (all(".pui-options-mark")[1] as HTMLElement).click());
  expect(inputs().map((input) => input.validationMessage)).toEqual(["", ""]);
});

test("Badge со значком, плашка Avatar в цвете, Progress делениями, BarList и Split", async () => {
  await render(
    <Split narrow="hidden" aside={<Avatar name="Срок" icon="bell" tone="yellow" shape="square" decorative />} footer={<Badge>Ниже</Badge>}>
      <Badge icon="clock" tone="yellow">
        5 часов
      </Badge>
      <Progress segments value={2} max={5} ariaLabel="Ответили" />
      <Progress segments value={30} max={100} ariaLabel="Просмотрели" />
      <BarList
        ariaLabel="Итоги"
        total={4}
        max={2}
        moreLabel={(count) => `и ещё ${count}`}
        items={[
          { label: "Склад", value: 3, icon: "check", tone: "blue" },
          { label: "Отчёты", value: 1 },
          { label: "Обучение", value: 0 },
        ]}
      />
      <BarList ariaLabel="Варианты" items={[{ label: "Лофт" }, { label: "База", value: 2 }, { label: "Боулинг", value: 1 }]} />
    </Split>,
  );
  expect($(".pui-split-main .pui-badge > .pui-icon")).toBeTruthy();
  expect($(".pui-split-aside").className).toContain("pui-split-aside-hidden");
  expect($(".pui-split-aside > .pui-split-stick")).toBeTruthy(); // прилипает блок внутри колонки, а не сама колонка сетки
  expect($(".pui-split-aside .pui-avatar-face").className).toContain("pui-avatar-tone-yellow");
  expect(text($(".pui-split-below"))).toBe("Ниже");
  const [ticks, solid] = all(".pui-progress");
  expect([ticks!.children.length, ticks!.querySelectorAll("[data-on]").length, ticks!.getAttribute("aria-valuemax")]).toEqual([5, 2, "5"]);
  expect(solid!.querySelector(".pui-progress-fill")).toBeTruthy(); // больше 24 делений не рисуем
  const [results, plain] = all(".pui-bar-list");
  expect(all(".pui-bar-list-row", results).map((row) => [text($(".pui-bar-list-name", row)), text($(".pui-bar-list-value", row)), $(".pui-bar-list-fill", row).style.width])).toEqual([
    ["Склад", "75%", "75%"],
    ["Отчёты", "25%", "25%"],
  ]);
  expect(text($(".pui-bar-list-more", results))).toBe("и ещё 1");
  expect(all(".pui-bar-list-row", results)[0]!.className).toContain("pui-bar-list-blue");
  // Без total справа сами значения, полосы от наибольшего. В строке без значения одно название: кружка и квадрата, похожих на флажок, у неё нет
  expect(all(".pui-bar-list-row", plain).map((row) => [row.querySelector("[class*=pui-bar-list-dot]") !== null, row.querySelector(".pui-bar-list-value")?.textContent, row.querySelector<HTMLElement>(".pui-bar-list-fill")?.style.width])).toEqual([
    [false, undefined, undefined],
    [false, "2", "100%"],
    [false, "1", "50%"],
  ]);
});

test("Progress с label: подпись над полосой, значение справа, полоса названа подписью", async () => {
  await render(<Progress label="Заполнено" value={12} max={20} className="own" />);
  expect($(".pui-progress-field").classList.contains("own")).toBe(true);
  expect(text($(".pui-progress-head"))).toBe("Заполнено12 из 20");
  const bar = $('[role="progressbar"]');
  expect(text(document.getElementById(bar.getAttribute("aria-labelledby")!)!)).toBe("Заполнено");
  expect([bar.getAttribute("aria-valuetext"), bar.hasAttribute("aria-label"), bar.classList.contains("own")]).toEqual(["12 из 20", false, false]);
  // При max 100 значение в процентах, свой текст даёт format
  await render(<Progress label="Готово" value={59.6} />);
  expect(all(".pui-progress-value").map(text)).toContain("60%");
  await render(<Progress label="Бюджет" value={3} max={4} format={(value, max) => `${value} из ${max} млн ₽`} />);
  expect(all(".pui-progress-value").map(text)).toContain("3 из 4 млн ₽");
  expect(all('[role="progressbar"]').map((one) => one.getAttribute("aria-valuetext"))).toContain("3 из 4 млн ₽");
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  expect(css).toContain(".pui-progress-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }");
  expect(css).toContain(".pui-row > :is(.pui-progress, .pui-progress-field) { flex: 1 1 60px; width: auto; min-width: 0; }");
});

test("Progress без label: одна полоса с ariaLabel, без обоих предупреждение в консоли", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await render(<Progress ariaLabel="Готово" value={1} max={4} className="own" />);
  expect(document.querySelector(".pui-progress-field")).toBeNull();
  const bar = $('[role="progressbar"]');
  expect([bar.getAttribute("aria-label"), bar.hasAttribute("aria-valuetext"), bar.classList.contains("own")]).toEqual(["Готово", false, true]);
  expect(warn).not.toHaveBeenCalled();
  await render(<Progress value={1} max={4} />);
  expect(warn.mock.calls.flat().join(" ")).toContain("Progress: без label и ariaLabel");
});

test("Фиолетовый есть у всех, кто берёт цвет по смыслу: Badge, Dot, Tag, Banner и строка BarList", async () => {
  await render(
    <>
      <Badge tone="purple">Черновик</Badge>
      <Dot tone="purple" label="Отпуск" />
      <Tag tone="purple">Дизайн</Tag>
      <Banner tone="purple">Опрос закрыт</Banner>
      <BarList ariaLabel="Отделы" items={[{ label: "Дизайн", value: 3, tone: "purple" }]} />
    </>,
  );
  expect($(".pui-badge").className).toContain("pui-badge-purple");
  expect(all(".pui-dot").map((dot) => dot.classList.contains("pui-dot-purple"))).toEqual([true, true]);
  expect($(".pui-banner").className).toContain("pui-banner-purple");
  expect($(".pui-bar-list-row").className).toContain("pui-bar-list-purple");
  const data = readFileSync("src/ui/css/60-data.css", "utf8");
  for (const rule of [".pui-badge-purple { background: var(--pui-sched-purple); color: color-mix(in oklab, var(--pui-purple) 35%, var(--pui-foreground)); }", ".pui-dot-purple { --pui-own: var(--pui-purple); }"]) expect(data).toContain(rule);
  expect(readFileSync("src/ui/css/74-charts.css", "utf8")).toContain(".pui-bar-list-purple { --pui-bar-list-tone: var(--pui-purple); }");
});

test("Split narrow=\"above\": в узком окне боковая колонка встаёт первой", async () => {
  await render(
    <Split narrow="above" aside={<Badge>Сводка</Badge>}>
      <Badge>Описание</Badge>
    </Split>,
  );
  expect($(".pui-split-aside").className).toBe("pui-split-aside pui-split-aside-above");
  expect(readFileSync("src/ui/css/20-layout.css", "utf8")).toMatch(/@container pui \(max-width: [\d.]+px\) \{[^@]*\.pui-split-aside-above \{ order: -1; \}/);
});
