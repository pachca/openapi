import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, test, vi } from "vitest";
import { StrictMode, act, useState, type ComponentProps, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createPortal } from "react-dom";
import { err } from "@pachca/app-sdk";
import { Button } from "../src/ui/Button.tsx";
import { Dialog } from "../src/ui/Dialog.tsx";
import { IconButton } from "../src/ui/IconButton.tsx";
import { Kbd } from "../src/ui/Kbd.tsx";
import { Menu } from "../src/ui/Menu.tsx";
import { MessageInput } from "../src/ui/MessageInput.tsx";
import { NavTabs } from "../src/ui/NavTabs.tsx";
import { Page } from "../src/ui/Page.tsx";
import { Popover } from "../src/ui/Popover.tsx";
import { Notifications } from "../src/ui/Notifications.tsx";
import { Tabs } from "../src/ui/Tabs.tsx";
import { Tooltip } from "../src/ui/Tooltip.tsx";
import { confirm } from "../src/ui/confirm.tsx";
import { useDialog } from "../src/ui/internal/dialogContext.tsx";
import { applyHostControls } from "../src/ui/internal/hostControls.ts";
import { ICONS } from "../src/ui/icons.ts";
import { toast } from "../src/ui/toast.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let place: HTMLElement;
let errors: unknown[];

beforeEach(() => {
  errors = [];
  vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args[0]));
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await wait(20);
  // Отказы действий пишутся в консоль нарочно, предупреждений React и base-ui быть не должно
  assert.deepEqual(errors.filter((e) => !(e instanceof Error) || !["нет", "внутреннее"].includes(e.message)), []);
  for (const close of all(".pui-toast:not([data-leaving]) > .pui-icon-button")) await press(close);
  if (all(".pui-toast").length > 0) await wait(550);
  place.remove();
  vi.restoreAllMocks();
});

const render = (node: ReactNode) => act(async () => root.render(<StrictMode>{node}</StrictMode>));
const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const all = (selector: string, inside: ParentNode = document) => [...inside.querySelectorAll<HTMLElement>(selector)];
const $ = (selector: string, inside: ParentNode = document) => {
  const found = inside.querySelector<HTMLElement>(selector);
  assert(found, `нет ${selector}`);
  return found;
};
const text = (el: Element | null | undefined) => el?.textContent ?? "";
const byText = (selector: string, value: string) => {
  const found = all(selector).filter((el) => text(el) === value);
  assert.equal(found.length, 1, `«${value}» нашлось ${found.length}`);
  return found[0]!;
};
const focused = () => document.activeElement as HTMLElement;
const toasts = () => all(".pui-toast:not([data-leaving]) p").map(text);
const titles = () => all('[role="dialog"] h2').map(text);

async function press(el: Element) {
  await act(async () => {
    (el as HTMLElement).focus();
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      el.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" } as PointerEventInit));
  });
}
async function key(name: string, el: Element = focused()) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent("keyup", { key: name, bubbles: true, cancelable: true }));
  });
}
const point = (el: Element, type: "pointerover" | "pointerout", pointerType = "mouse") =>
  act(async () => void el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget: document.body } as PointerEventInit)));

/** Обещание, которое завершает сам тест. */
function later() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((ok, no) => ((resolve = ok), (reject = no)));
  return { promise, resolve, reject };
}
const open = async (trigger: string) => {
  await press(document.querySelector(`.pui-portal ${trigger}`) ?? $(trigger, place));
  await wait(60);
};

// ───────────────────────────── IconButton, Tooltip

test("IconButton: подпись это имя кнопки, промис занимает кнопку и второй раз не вызывает", async () => {
  const job = later();
  let calls = 0;
  await render(<IconButton icon="trash" label="Удалить" danger onClick={() => (calls++, job.promise)} />);
  const button = $("button");
  assert.equal(button.getAttribute("aria-label"), "Удалить");
  assert.equal(button.getAttribute("type"), "button");
  assert.equal(button.hasAttribute("title"), false);
  await press(button);
  assert.equal(button.getAttribute("aria-busy"), "true");
  await press(button);
  assert.equal(calls, 1);
  await act(async () => job.reject(new Error("внутреннее")));
  assert.equal(button.getAttribute("aria-busy"), null);
  assert.deepEqual(toasts(), ["Не получилось. Повторите"]);
});

test("IconButton: ссылка роутера вместо кнопки", async () => {
  let clicked = 0;
  await render(<IconButton icon="settings" label="Настройки" render={<a href="#settings" onClick={() => clicked++} />} />);
  const link = $("a");
  assert.equal(link.getAttribute("aria-label"), "Настройки");
  assert.equal(link.getAttribute("href"), "#settings");
  assert.equal(all("svg", link).length, 1);
  await press(link);
  assert.equal(clicked, 1);
});

test("IconButton: размеры 24, 28 и 36 и цвета: серый, цвета текста, основной, красный", async () => {
  await render(
    <>
      <IconButton icon="x" label="Убрать адрес" size={36} />
      <IconButton icon="panel-left" label="Разделы" tone="default" />
      <IconButton icon="star" label="В избранное" tone="primary" size={24} />
      <IconButton icon="settings" label="Настройки" />
    </>
  );
  const [lg, plain, primary, muted] = all("button");
  assert.equal(lg!.className, "pui-icon-button pui-icon-button-lg");
  assert.equal(plain!.className, "pui-icon-button pui-icon-button-md pui-icon-button-default");
  assert.equal(primary!.className, "pui-icon-button pui-icon-button-sm pui-icon-button-primary");
  assert.equal(muted!.className, "pui-icon-button pui-icon-button-md");
  const css = readFileSync("src/ui/css/30-overlays.css", "utf8");
  assert.ok(css.includes(".pui-icon-button-lg { padding: 8px; }"));
  assert.ok(css.includes(".pui-icon-button-default { color: var(--pui-foreground); }"));
  assert.ok(css.includes(".pui-icon-button-danger:hover { background: var(--pui-destructive-banner); }"));
  // Поиск в списке рисуется как поиск в шапке: тот же .pui-search с лупой и крестиком
  const choices = readFileSync("src/ui/css/50-choices.css", "utf8");
  assert.ok(choices.includes(".pui-choice-search { flex: none; width: auto; margin: 8px; }"));
});

test("IconButton: подсказка под указателем через 300 мс, на касание её нет, нажатие её убирает", async () => {
  await render(<IconButton icon="x" label="Закрыть" />);
  const button = $("button");
  await point(button, "pointerover", "touch");
  await wait(350);
  assert.equal(all(".pui-tip").length, 0);
  await point(button, "pointerover");
  await wait(100);
  assert.equal(all(".pui-tip").length, 0);
  await wait(300);
  assert.equal(text($(".pui-tip")), "Закрыть");
  assert.equal(button.getAttribute("aria-describedby"), null, "имя уже есть, дважды не читать");
  await press(button);
  assert.equal(all(".pui-tip").length, 0);
});

test("IconButton: с клавиатуры подсказка сразу, Esc её убирает, фокус из кода её не показывает", async () => {
  await wait(250);
  await render(<IconButton icon="x" label="Закрыть" />);
  await key("Escape", document.body);
  await act(async () => $("button").focus());
  assert.equal(all(".pui-tip").length, 0);
  await act(async () => $("button").blur());
  await key("Tab", document.body);
  await act(async () => $("button").focus());
  assert.equal(text($(".pui-tip")), "Закрыть");
  await key("Escape");
  await wait(200);
  assert.equal(all(".pui-tip").length, 0);
});

test("Tooltip: описывает элемент, пока показана, работает и над отключённой кнопкой, своя подсказка кнопки молчит", async () => {
  await wait(250);
  await render(
    <>
      <Tooltip content="Нет прав">
        <Button disabled>Отозвать</Button>
      </Tooltip>
      <Tooltip content="Другой текст">
        <IconButton icon="copy" label="Копировать" />
      </Tooltip>
    </>
  );
  const [disabled, icon] = all("button");
  await point(disabled!, "pointerover");
  await wait(350);
  assert.equal(text($(".pui-tip")), "Нет прав");
  assert.equal(document.getElementById(disabled!.getAttribute("aria-describedby")!)!.textContent, "Нет прав");
  await point(disabled!, "pointerout");
  await point(icon!, "pointerover");
  await wait(20);
  assert.deepEqual(all(".pui-tip").map(text), ["Другой текст"], "следующая сразу и одна");
  assert.equal(disabled!.getAttribute("aria-describedby"), null);
  await point(icon!, "pointerout");
  await wait(200);
  assert.equal(all(".pui-tip").length, 0);
});

test("Tooltip может стоять вокруг кнопки меню и внутри trigger", async () => {
  await render(
    <Menu
      trigger={
        <Tooltip content="Ещё">
          <IconButton icon="ellipsis" label="Действия" />
        </Tooltip>
      }
      items={[{ label: "Изменить" }]}
    />
  );
  await open("button");
  assert.equal(all('[role="menuitem"]').length, 1);
});

test("Tooltip не встаёт под кнопку Пачки в углу: у правого края уходит под элемент, левее и без кнопки Пачки над ним", async () => {
  const html = document.documentElement;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(28);
  const side = async (left: number) => {
    await wait(250);
    await render(<IconButton key={left} icon="ellipsis" label="Действия" />);
    const button = $("button");
    button.getBoundingClientRect = () => new DOMRect(left, 70, 28, 28);
    await point(button, "pointerover");
    await wait(350);
    const shown = $(".pui-tip").dataset.side;
    await point(button, "pointerout");
    await wait(200);
    return shown;
  };
  const clear = () => {
    html.removeAttribute("data-pachca-controls");
    for (const name of ["top", "right", "width", "height"]) html.style.removeProperty(`--pachca-controls-${name}`);
    history.replaceState(null, "", "/");
  };
  try {
    history.replaceState(null, "", "/?controls=12,20,60,36");
    applyHostControls(document);
    assert.equal(await side(window.innerWidth - 60), "bottom", "над кнопкой подсказка зашла бы под угол");
    assert.equal(await side(100), "top", "слева от угла места сверху хватает");
    clear();
    assert.equal(await side(window.innerWidth - 60), "top", "без кнопки Пачки угол свободен");
  } finally {
    clear();
  }
});

// ───────────────────────────── Menu

const dots = <IconButton icon="ellipsis" label="Действия" />;

test("Menu: пустые пункты и лишние черты пропадают, выбор вызывает действие один раз и закрывает меню", async () => {
  let edited = 0;
  await render(
    <Menu
      trigger={dots}
      items={["divider", false, { label: "Изменить", icon: "edit", onSelect: () => edited++ }, "divider", null, "divider", { label: "Удалить", danger: true }, undefined, "divider"]}
    />
  );
  await open("button");
  const menu = $('[role="menu"]');
  assert.deepEqual(all('[role="menuitem"], [role="separator"]', menu).map((el) => text(el) || "—"), ["Изменить", "—", "Удалить"]);
  assert.equal(menu.getAttribute("aria-labelledby"), $("button").id);
  await press(byText('[role="menuitem"]', "Изменить"));
  await wait(200);
  assert.equal(edited, 1);
  assert.equal(all('[role="menu"]').length, 0);
});

test("Menu: подпись группы над пунктами до черты, пустые подписи пропадают, стрелки её пропускают", async () => {
  const chosen: string[] = [];
  await render(
    <Menu
      trigger={<Button>Вид</Button>}
      items={[
        { group: "Сортировка" },
        { label: "Сначала новые", checked: true, onSelect: () => chosen.push("новые") },
        { label: "Сначала старые", checked: false, onSelect: () => chosen.push("старые") },
        "divider",
        { group: "Пусто" },
        "divider",
        { label: "Удалить", danger: true },
        { group: "В конце" },
      ]}
    />
  );
  const button = $("button");
  await act(async () => button.focus());
  await key("ArrowDown");
  await wait(60);
  const menu = $('[role="menu"]');
  const groups = all('[role="group"]', menu);
  assert.equal(groups.length, 1);
  const label = document.getElementById(groups[0]!.getAttribute("aria-labelledby")!)!;
  assert.ok(label.classList.contains("pui-menu-group-label"));
  assert.equal(text(label), "Сортировка");
  assert.deepEqual(all('[role="menuitemcheckbox"]', groups[0]!).map(text), ["Сначала новые", "Сначала старые"]);
  assert.deepEqual(all(".pui-menu-group-label", menu).map(text), ["Сортировка"], "подписи без пунктов под ними не видны");
  assert.equal(all(".pui-menu-divider", menu).length, 1);
  assert.equal(text(focused()), "Сначала новые", "стрелка сразу на пункт, подпись не цель");
  await key("Enter");
  await wait(200);
  assert.deepEqual(chosen, ["новые"]);
  const css = readFileSync("src/ui/css/30-overlays.css", "utf8");
  assert.match(css, /\.pui-menu-group-label \{ padding: 8px 10px; overflow: hidden; color: var\(--pui-muted\); font-size: 14px; line-height: 20px; font-weight: 400; text-overflow: ellipsis; white-space: nowrap;/);
});

test("Menu в шапке Page: открытое меню не перестраивает шапку, стражи фокуса base-ui кнопками не считаются", async () => {
  await render(
    <Page
      tabs={
        <NavTabs ariaLabel="Разделы" items={[{ label: "Заявки", render: <a href="#a" /> }]} />
      }
      actions={<Menu trigger={<Button narrowIcon="ellipsis">Ещё</Button>} items={[{ label: "Настройки" }]} />}
    />
  );
  await open(".pui-page-actions button");
  assert.equal(all('[role="menu"]').length, 1);
  const css = readFileSync("src/ui/css/20-layout.css", "utf8");
  const lists = [...css.matchAll(/\.pui-page-actions > (:not\([^)]*\))/g)].map((m) => m[1]!);
  assert.ok(lists.length >= 9);
  const extra = all(".pui-page-actions > *").filter((el) => el.tagName !== "BUTTON");
  assert.ok(extra.length > 0, "base-ui ставит стражей рядом с кнопкой открытого меню");
  for (const list of new Set(lists)) for (const el of extra) assert.equal(el.matches(list), false, `${el.outerHTML.slice(0, 80)} считается кнопкой шапки`);
});

test("Menu: отключённый пункт не срабатывает, отмеченный читается отмеченным, ссылка остаётся ссылкой", async () => {
  let calls = 0;
  await render(
    <Menu
      trigger={<Button>Ещё</Button>}
      items={[
        { label: "Скопировать", disabled: true, onSelect: () => calls++ },
        { label: "Уведомлять", checked: true },
        { label: "Профиль", render: <a href="#profile" /> },
        { label: "Новый чат", description: "Создать беседу или канал" },
      ]}
    />
  );
  await open("button");
  await press(byText('[role="menuitem"]', "Скопировать"));
  assert.equal(calls, 0);
  assert.equal($('[role="menuitemcheckbox"]').getAttribute("aria-checked"), "true");
  assert.equal($("a.pui-menu-item").getAttribute("href"), "#profile");
  assert.equal($("a.pui-menu-item").getAttribute("role"), "menuitem");
});

test("Menu: стрелки водят, Enter выбирает, Esc закрывает и возвращает фокус", async () => {
  const chosen: string[] = [];
  await render(<Menu trigger={dots} items={["Первый", "Второй", "Третий"].map((label) => ({ label, onSelect: () => chosen.push(label) }))} />);
  const button = $("button");
  await act(async () => button.focus());
  await key("ArrowDown");
  await wait(60);
  await key("ArrowDown");
  await wait(20);
  await key("Enter");
  await wait(200);
  assert.deepEqual(chosen, ["Второй"]);
  assert.equal(focused(), button);
  await open("button");
  await key("Escape");
  await wait(200);
  assert.equal(all('[role="menu"]').length, 0);
  assert.equal(focused(), button);
  assert.deepEqual(chosen, ["Второй"]);
});

test("Menu: пока действие идёт, кнопка занята и меню не открыть, отказ уведомлением", async () => {
  const job = later();
  await render(<Menu trigger={dots} items={[{ label: "Удалить", onSelect: () => job.promise }]} />);
  await open("button");
  await press($('[role="menuitem"]'));
  await wait(200);
  const button = $("button", place);
  assert.equal(button.getAttribute("aria-busy"), "true");
  await press(button);
  await wait(60);
  assert.equal(all('[role="menu"]').length, 0);
  await act(async () => job.reject(new Error("нет")));
  await wait(20);
  assert.deepEqual(toasts(), ["Не получилось. Повторите"]);
  assert.equal(button.getAttribute("aria-busy"), null);
  await press(button);
  await wait(60);
  assert.equal(all('[role="menu"]').length, 1);
});

test("Menu: окно, открытое пунктом, по закрытии возвращает фокус на кнопку меню", async () => {
  function App() {
    const [editing, edit] = useState(false);
    return (
      <>
        <Menu trigger={dots} items={[{ label: "Изменить", onSelect: () => edit(true) }]} />
        {editing && (
          <Dialog title="Изменить" onClose={() => edit(false)}>
            <input id="name" />
          </Dialog>
        )}
      </>
    );
  }
  await render(<App />);
  const button = $("button");
  await open("button");
  await press($('[role="menuitem"]'));
  await wait(250);
  assert.equal(focused().id, "name");
  await key("Escape");
  await wait(100);
  assert.deepEqual(titles(), []);
  assert.equal(focused(), button);
});

// ───────────────────────────── Popover

test("Popover: заголовок, close из содержимого, Esc возвращает фокус", async () => {
  await render(
    <Popover trigger={<Button>Фильтр</Button>} title="Показать">
      {(close) => <Button onClick={close}>Готово</Button>}
    </Popover>
  );
  await open("button");
  const panel = $('[role="dialog"]');
  assert.equal(text(document.getElementById(panel.getAttribute("aria-labelledby")!)), "Показать");
  await press(byText("button", "Готово"));
  await wait(200);
  assert.equal(all('[role="dialog"]').length, 0);
  await open("button");
  await key("Escape");
  await wait(200);
  assert.equal(all('[role="dialog"]').length, 0);
  assert.equal(text(focused()), "Фильтр");
});

test("Popover: без заголовка назван по кнопке, закрыть его может форма внутри", async () => {
  const Close = () => {
    const panel = useDialog();
    return <Button onClick={() => panel!.close()}>Применить</Button>;
  };
  await render(
    <Popover trigger={<Button>Фильтр</Button>} width={320}>
      <Close />
    </Popover>
  );
  await open("button");
  const panel = $('[role="dialog"]');
  assert.equal(text(document.getElementById(panel.getAttribute("aria-labelledby")!)), "Фильтр");
  assert.equal(panel.style.width, "320px");
  await press(byText("button", "Применить"));
  await wait(200);
  assert.equal(all('[role="dialog"]').length, 0);
});

test("Notifications: счётчик на кнопке, пункт назван заголовком, нажатие закрывает панель и открывает своё", async () => {
  const opened: string[] = [];
  await render(
    <Notifications
      items={[
        { id: 1, title: "Вызов ждёт ответа: Анна", text: "Клиент не может оплатить заказ", time: "18:31", tone: "yellow", onOpen: () => opened.push("call") },
        { id: 2, title: "Лев ищет замену", icon: "refresh-cw" },
      ]}
    />
  );
  assert.equal(all(".pui-notifications-dot").length, 1, "есть новое: точка на колокольчике");
  assert.equal(text($(".pui-notifications-trigger")), "Уведомления, новых: 2");
  await open("button");
  const panel = $('[role="dialog"]');
  assert.match(text(document.getElementById(panel.getAttribute("aria-labelledby")!)), /^Уведомления/, "панель названа кнопкой, её подпись для диктора");
  assert.equal(all(".pui-popover-title", panel).length, 0, "заголовка в панели нет");
  const row = $("button.pui-notification", panel);
  assert.equal(text(document.getElementById(row.getAttribute("aria-labelledby")!)), "Вызов ждёт ответа: Анна");
  assert.equal(all("div.pui-notification", panel).length, 1, "без onOpen строка не кнопка");
  await press(row);
  await wait(200);
  assert.deepEqual(opened, ["call"]);
  assert.equal(all('[role="dialog"]').length, 0);
});

test("Notifications: пустой список говорит, что нового нет, а пока грузится, кнопки нет", async () => {
  await render(<Notifications items={undefined} />);
  assert.equal(all("button").length, 0);
  await render(<Notifications items={[]} />);
  assert.equal(all(".pui-notifications-dot").length, 0);
  await open("button");
  assert.equal(text($(".pui-notifications-empty")), "Новых уведомлений нет");
});

// ───────────────────────────── Dialog

function WithDialog(props: Omit<ComponentProps<typeof Dialog>, "title" | "onClose"> & { onClose?: () => unknown; stays?: boolean }) {
  const { onClose, stays, ...rest } = props;
  const [shown, show] = useState(false);
  return (
    <>
      <button id="open" onClick={() => show(true)}>
        открыть
      </button>
      {shown && (
        <Dialog
          {...rest}
          title="Новая заявка"
          onClose={() => {
            onClose?.();
            if (!stays) show(false);
          }}
        />
      )}
    </>
  );
}

test("Dialog: фокус в первом поле, скрытые и отключённые не считаются, по Esc закрывается один раз и фокус возвращается", async () => {
  let closed = 0;
  await render(
    <WithDialog onClose={() => closed++} actions={<Button variant="primary">Создать</Button>}>
      <input type="hidden" />
      <input disabled />
      <input tabIndex={-1} aria-hidden="true" />
      <a href="#x">ссылка</a>
      <textarea id="text" />
      <input id="after" />
    </WithDialog>
  );
  await open("#open");
  assert.equal(focused().id, "text");
  assert.equal(text(document.getElementById($('[role="dialog"]').getAttribute("aria-labelledby")!)), "Новая заявка");
  await key("Escape");
  await wait(50);
  assert.equal(closed, 1);
  assert.equal(focused().id, "open");
});

test("Dialog: без полей фокус на главной кнопке, без кнопок на самом окне", async () => {
  await render(
    <WithDialog
      actions={
        <>
          <Button>Отменить</Button>
          <Button variant="primary" danger>Удалить</Button>
        </>
      }
    >
      <p>Точно?</p>
    </WithDialog>
  );
  await open("#open");
  assert.equal(text(focused()), "Удалить");
  await act(async () => root.render(null));
  await render(
    <WithDialog>
      <p>Подробности</p>
    </WithDialog>
  );
  await open("#open");
  assert.equal(focused().getAttribute("role"), "dialog");
});

test("Dialog: рядом с кнопкой удаления фокус на главной, в каком бы порядке они ни стояли", async () => {
  await render(
    <WithDialog
      actions={
        <>
          <Button danger>Отклонить</Button>
          <Button variant="primary" danger>Удалить</Button>
          <Button variant="primary">Согласовать</Button>
        </>
      }
    >
      <p>Подробности</p>
    </WithDialog>
  );
  await open("#open");
  assert.equal(text(focused()), "Согласовать");
});

test("Dialog: повтор Enter, который держат с открытия окна, не нажимает кнопку и не отправляет форму", async () => {
  await render(
    <WithDialog actions={<Button variant="primary" danger>Удалить</Button>}>
      <input id="name" />
      <textarea id="text" />
    </WithDialog>
  );
  await open("#open");
  const passes = async (el: Element, repeat: boolean) => {
    let passed = false;
    await act(async () => void (passed = el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat, bubbles: true, cancelable: true }))));
    return passed;
  };
  const remove = byText(".pui-dialog-footer button", "Удалить");
  assert.deepEqual([await passes(remove, true), await passes(remove, false)], [false, true]);
  assert.deepEqual([await passes($("#name"), true), await passes($("#name"), false)], [false, true]);
  assert.equal(await passes($("#text"), true), true);
});

test("Dialog: autoFocus автора сильнее, фокус всё равно возвращается туда, откуда открыли", async () => {
  await render(
    <WithDialog>
      <input id="first" />
      <input id="second" autoFocus />
    </WithDialog>
  );
  await open("#open");
  assert.equal(focused().id, "second");
  await press($('[aria-label="Закрыть"]'));
  await wait(50);
  assert.deepEqual(titles(), []);
  assert.equal(focused().id, "open");
});

test("Dialog: в шапке стрелка «Назад», заголовок и крестик, обе кнопки закрывают окно и возвращают фокус", async () => {
  await render(
    <WithDialog>
      <input id="first" />
    </WithDialog>
  );
  await open("#open");
  // Какая из двух кнопок видна, решают стили: стрелка во весь экран рядом с кнопкой Пачки, крестик в остальных случаях
  assert.deepEqual(
    [...$(".pui-dialog-header").children].map((el) => [el.tagName, el.className.split(" ").find((name) => name.startsWith("pui-dialog-")), el.getAttribute("aria-label")]),
    [
      ["BUTTON", "pui-dialog-back", "Назад"],
      ["H2", "pui-dialog-title", null],
      ["BUTTON", "pui-dialog-close", "Закрыть"],
    ]
  );
  // Фокус в поле, а не на первой кнопке шапки
  assert.equal(focused().id, "first");
  await press($(".pui-dialog-back"));
  await wait(50);
  assert.deepEqual(titles(), []);
  assert.equal(focused().id, "open");
  await open("#open");
  await press($(".pui-dialog-close"));
  await wait(50);
  assert.deepEqual(titles(), []);
  assert.equal(focused().id, "open");
});

test("Dialog: нажатие мимо просит закрыть, но окно открыто, пока его рисуют", async () => {
  let closed = 0;
  await render(
    <WithDialog onClose={() => closed++} stays>
      <input />
    </WithDialog>
  );
  await open("#open");
  await wait(50);
  await press($(".pui-dialog-backdrop"));
  await wait(50);
  assert.equal(closed, 1);
  assert.deepEqual(titles(), ["Новая заявка"]);
  await press($(".pui-dialog-body"));
  assert.equal(closed, 1);
});

test("Dialog: close из содержимого действует только для своего окна и только пока оно открыто", async () => {
  const closed: string[] = [];
  const handles: Record<string, () => void> = {};
  const Take = ({ name }: { name: string }) => {
    handles[name] = useDialog()!.close;
    return null;
  };
  function App({ name }: { name: string }) {
    return (
      <Dialog key={name} title={name} onClose={() => closed.push(name)}>
        <Take name={name} />
      </Dialog>
    );
  }
  await render(<App name="первое" />);
  await wait(30);
  await act(async () => handles["первое"]!());
  assert.deepEqual(closed, ["первое"]);
  await render(<App name="второе" />);
  await wait(30);
  assert.deepEqual(titles(), ["второе"]);
  await act(async () => handles["первое"]!());
  assert.deepEqual(closed, ["первое"], "поздний ответ чужое окно не закрывает");
  await act(async () => handles["второе"]!());
  assert.deepEqual(closed, ["первое", "второе"]);
});

test("Dialog: кнопки формы встают под прокрутку", async () => {
  const Foot = () => {
    const dialog = useDialog();
    return dialog?.footer ? createPortal(<Button variant="primary">Создать</Button>, dialog.footer) : null;
  };
  await render(
    <WithDialog>
      <Foot />
    </WithDialog>
  );
  await open("#open");
  assert.equal(text($(".pui-dialog-footer")), "Создать");
  assert.equal(text(focused()), "Создать");
});

test("Dialog: меню внутри закрывается по Esc и нажатию мимо раньше окна", async () => {
  let closed = 0;
  await render(
    <WithDialog onClose={() => closed++} stays>
      <Menu trigger={dots} items={[{ label: "Изменить" }]} />
    </WithDialog>
  );
  await open("#open");
  await open('[aria-label="Действия"]');
  assert.equal(all('[role="menu"]').length, 1);
  await key("Escape");
  await wait(200);
  assert.equal(all('[role="menu"]').length, 0);
  assert.equal(closed, 0);
  await open('[aria-label="Действия"]');
  await wait(50);
  await press($(".pui-dialog-backdrop"));
  await wait(200);
  assert.equal(all('[role="menu"]').length, 0);
  assert.equal(closed, 0);
  await press($(".pui-dialog-backdrop"));
  assert.equal(closed, 1);
});

// ───────────────────────────── confirm

const ask = async (options: Partial<Parameters<typeof confirm>[0]> = {}) => {
  const answers: boolean[] = [];
  await act(async () => void confirm({ title: "Удаление", confirm: "Удалить", ...options }).then((yes) => answers.push(yes)));
  await wait(60);
  return answers;
};

test("confirm: фокус на действии, Enter соглашается, текст это описание окна", async () => {
  const answers = await ask({ text: "Действие нельзя отменить.", danger: true });
  assert.deepEqual(titles(), ["Удаление"]);
  assert.equal(text(document.getElementById($('[role="dialog"]').getAttribute("aria-describedby")!)), "Действие нельзя отменить.");
  assert.equal(text(focused()), "Удалить");
  assert(focused().classList.contains("pui-button-primary"));
  assert(focused().classList.contains("pui-button-danger"));
  await press(focused());
  await wait(30);
  assert.deepEqual(answers, [true]);
  assert.deepEqual(titles(), []);
});

test("confirm: Esc, крестик, «Отменить» и нажатие мимо это отказ", async () => {
  for (const how of [
    () => key("Escape"),
    () => press($('[role="dialog"] [aria-label="Закрыть"]')),
    () => press(byText("button", "Не надо")),
    () => press($(".pui-dialog-backdrop")),
  ]) {
    const answers = await ask({ cancel: "Не надо" });
    await how();
    await wait(30);
    assert.deepEqual(answers, [false]);
    assert.deepEqual(titles(), []);
  }
});

test("confirm: несколько вопросов подряд идут по одному", async () => {
  const first = await ask({ title: "Первый" });
  const second = await ask({ title: "Второй" });
  assert.deepEqual(titles(), ["Первый"]);
  await press(byText("button", "Удалить"));
  await wait(60);
  assert.deepEqual(first, [true]);
  assert.deepEqual(titles(), ["Второй"]);
  assert.equal($(".pui-dialog-backdrop").hasAttribute("data-pui-stacked"), false);
  await key("Escape");
  await wait(30);
  assert.deepEqual(second, [false]);
  assert.deepEqual(titles(), []);
});

test("confirm поверх окна: Esc закрывает только вопрос, окно под ним притемнено без второго фона", async () => {
  let closed = 0;
  const answers: boolean[] = [];
  await render(
    <WithDialog
      onClose={() => closed++}
      actions={
        <Button id="ask" onClick={async () => void answers.push(await confirm({ title: "Не сохранять?", confirm: "Не сохранять" }))}>
          Закрыть без сохранения
        </Button>
      }
    >
      <input />
    </WithDialog>
  );
  await open("#open");
  await open("#ask");
  assert.deepEqual(titles(), ["Новая заявка", "Не сохранять?"]);
  const [below, above] = all(".pui-dialog");
  assert.deepEqual([below!, above!].map((el) => el.hasAttribute("data-pui-covered")), [true, false]);
  assert.deepEqual(all(".pui-dialog-backdrop").map((el) => el.hasAttribute("data-pui-stacked")), [false, true]);
  await act(async () => (document.activeElement as HTMLElement).blur());
  await key("Escape", document.body);
  await wait(60);
  assert.deepEqual(answers, [false]);
  assert.equal(closed, 0);
  assert.deepEqual(titles(), ["Новая заявка"]);
  assert.equal($(".pui-dialog").hasAttribute("data-pui-covered"), false);
  assert.equal(focused().id, "ask");
  await key("Escape");
  await wait(30);
  assert.equal(closed, 1);
});

// ───────────────────────────── уведомления

test("toast: не больше трёх, повтор не копится, крестик убирает", async () => {
  await act(async () => ["один", "два", "три", "два", "четыре"].forEach((t) => toast(t)));
  assert.deepEqual(toasts(), ["три", "два", "четыре"]);
  await press($(".pui-toast:not([data-leaving]) > .pui-icon-button"));
  assert.deepEqual(toasts(), ["два", "четыре"]);
  await wait(550);
  assert.equal(all(".pui-toast").length, 2);
});

test("toast: роль по тону, область объявляется диктору и при открытом окне", async () => {
  await act(async () => (toast("Бот создан", { tone: "success" }), toast("Не удалось сохранить", { tone: "error" })));
  assert.equal($(".pui-toast-success").getAttribute("role"), "status");
  assert.equal($(".pui-toast-error").getAttribute("role"), "alert");
  await render(<Dialog title="Окно" onClose={() => {}} />);
  await wait(60);
  assert.equal($(".pui-toasts").closest('[aria-hidden="true"]'), null);
});

test("toast: пояснение под текстом обычным начертанием до трёх строк", async () => {
  await act(async () => toast("Ошибка удаления", { tone: "error", description: "Сотрудник уже удалён" }));
  assert.equal($(".pui-toast-text > p:first-child").textContent, "Ошибка удаления");
  assert.equal($(".pui-toast-description").textContent, "Сотрудник уже удалён");
  const css = readFileSync("src/ui/css/30-overlays.css", "utf8");
  assert.match(css, /\.pui-toast-text > \.pui-toast-description \{ max-height: 60px; font-weight: 400; -webkit-line-clamp: 3; line-clamp: 3; \}/);
});

test("toast: значок по тону как в Пачке: info и help, без тона без значка", async () => {
  await act(async () => toast("Запись включена", { tone: "info" }));
  const info = $(".pui-toast-info");
  assert.equal(info.getAttribute("role"), "status");
  assert.equal($("svg path", info).getAttribute("d"), ICONS.info);
  await act(async () => toast("Нужна помощь?", { tone: "help", description: "Напишите в чат поддержки" }));
  const help = $(".pui-toast-help");
  assert.equal(help.getAttribute("role"), "status");
  assert.equal($("svg path", help).getAttribute("d"), ICONS["circle-question-mark"]);
  await act(async () => toast("Сохранено"));
  const plain = all(".pui-toast:not([data-leaving])").find((el) => text($("p", el)) === "Сохранено")!;
  assert.equal(plain.querySelector(".pui-toast-text")!.previousElementSibling, null, "перед текстом ничего");
});

test("toast: действие закрывает его, отказ действия показывает следующее", async () => {
  await act(async () => toast("Заявка удалена", { action: { label: "Вернуть", onClick: () => Promise.reject(new Error("нет")) } }));
  await press(byText(".pui-toast button", "Вернуть"));
  await wait(20);
  assert.deepEqual(toasts(), ["Не получилось. Повторите"]);
});

test("toast: уходит через 5 секунд, под указателем ждёт", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await act(async () => toast("Сохранено"));
    await act(async () => void vi.advanceTimersByTime(4900));
    assert.deepEqual(toasts(), ["Сохранено"]);
    await act(async () => void $(".pui-toast").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse", relatedTarget: document.body })));
    await act(async () => void vi.advanceTimersByTime(9000));
    assert.deepEqual(toasts(), ["Сохранено"]);
    await act(async () => void $(".pui-toast").dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: document.body })));
    await act(async () => void vi.advanceTimersByTime(5100));
    assert.deepEqual(toasts(), []);
    await act(async () => void vi.advanceTimersByTime(600));
    assert.equal(all(".pui-toast").length, 0);
  } finally {
    vi.useRealTimers();
  }
});

// ───────────────────────────── вкладки

test("Tabs: значение внутрь и наружу, выбранную второй раз не сообщает", async () => {
  const seen: unknown[][] = [];
  function App() {
    const [tab, setTab] = useState<"mine" | "all">("mine");
    return (
      <Tabs
        ariaLabel="Заявки"
        value={tab}
        onChange={(...args) => (seen.push(args), setTab(args[0]))}
        items={[
          { value: "mine", label: "Мои", count: 0 },
          { value: "all", label: "Все", count: "50+" },
        ]}
      />
    );
  }
  await render(<App />);
  const list = $('[role="tablist"]');
  assert.equal(list.getAttribute("aria-label"), "Заявки");
  const [mine, every] = all('[role="tab"]');
  assert.equal(text(mine), "Мои0");
  assert.deepEqual([mine!, every!].map((t) => t.getAttribute("aria-selected")), ["true", "false"]);
  await press(mine!);
  await press(every!);
  assert.deepEqual(seen, [["all"]]);
  assert.deepEqual([mine!, every!].map((t) => t.getAttribute("aria-selected")), ["false", "true"]);
  assert.deepEqual([mine!, every!].map((t) => t.tabIndex), [-1, 0]);
});

test("Tabs: стрелки, Home и End водят фокус и ничего не выбирают", async () => {
  let calls = 0;
  const items = ["a", "b", "c"].map((value) => ({ value, label: value }));
  await render(<Tabs ariaLabel="Список" value="a" onChange={() => calls++} items={items} />);
  const tabs = all('[role="tab"]');
  await act(async () => tabs[0]!.focus());
  const go = async (name: string) => (await key(name), tabs.indexOf(focused()));
  assert.equal(await go("ArrowRight"), 1);
  assert.equal(await go("End"), 2);
  assert.equal(await go("ArrowRight"), 0);
  assert.equal(await go("ArrowLeft"), 2);
  assert.equal(await go("Home"), 0);
  assert.equal(calls, 0);
});

test("Tabs: отказ обработчика уведомлением, значение не из списка не ломает клавиатуру", async () => {
  await render(<Tabs ariaLabel="Список" value={"нет" as string} onChange={() => Promise.reject(new Error("нет"))} items={[{ value: "a", label: "А" }, { value: "b", label: "Б" }]} />);
  assert.deepEqual(all('[role="tab"]').map((t) => t.tabIndex), [0, -1]);
  await press(all('[role="tab"]')[1]!);
  await wait(10);
  assert.deepEqual(toasts(), ["Не получилось. Повторите"]);
});

test("NavTabs: ссылки роутера со своим aria-current, число рядом", async () => {
  await render(
    <NavTabs items={[{ label: "Мои", render: <a href="#mine" aria-current="page" className="own" /> }, { label: "Все", render: <a href="#all" />, count: 12 }]} />
  );
  assert.equal($("nav").getAttribute("aria-label"), "Разделы");
  const [mine, every] = all("a");
  assert.equal(mine!.getAttribute("aria-current"), "page");
  assert(mine!.matches(".pui-tab.own"));
  assert.equal(text(every), "Все12");
  assert.equal(every!.getAttribute("href"), "#all");
});

test("NavTabs: раздел или число появились позже, текущий раздел остаётся виден, край растворяется", async () => {
  // Раскладки в happy-dom нет: буква шириной 10, ряд шириной 200
  const width = (el: Element) => text(el).length * 10;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return width(this);
  });
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    let left = 0;
    for (let el = this.previousElementSibling; el; el = el.previousElementSibling) left += width(el);
    return left;
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => 200);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function (this: HTMLElement) {
    return Math.max(200, width(this));
  });
  const sections = (count?: number, settings = true) => (
    <NavTabs
      items={[
        { label: "Заявки", render: <a href="#mine" /> },
        { label: "Входящие", render: <a href="#inbox" />, count: count },
        { label: "Отчёты", render: <a href="#now" aria-current="page" /> },
        settings && { label: "Настройки", render: <a href="#settings" /> },
      ]}
    />
  );
  await render(sections(undefined, false));
  const row = $(".pui-tabs-list");
  assert.equal(row.scrollLeft, 0); // 6 + 8 + 6 букв ровно в ряд
  assert(!row.hasAttribute("data-after"));
  await render(sections());
  await wait(0);
  assert(row.hasAttribute("data-after"));
  await render(sections(25));
  await wait(0);
  assert.equal(row.scrollLeft, 44); // вкладка целиком и 24 растворённого края
  // Сотрудник прокрутил сам: новое число справа его не возвращает
  row.scrollLeft = 0;
  await render(
    <NavTabs
      items={[
        { label: "Заявки", render: <a href="#mine" /> },
        { label: "Входящие", render: <a href="#inbox" />, count: 25 },
        { label: "Отчёты", render: <a href="#now" aria-current="page" /> },
        { label: "Настройки", render: <a href="#settings" />, count: 3 },
      ]}
    />
  );
  await wait(0);
  assert.equal(row.scrollLeft, 0);
});

test("NavTabs: свой шрифт догрузился, черта встаёт под раздел заново", async () => {
  let letter = 10;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return text(this).length * letter;
  });
  const observed = new Map<Element, () => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private update: () => void) {}
      observe(el: Element) {
        observed.set(el, this.update);
      }
      unobserve(el: Element) {
        observed.delete(el);
      }
      disconnect() {}
    }
  );
  const sections = (current: number) => (
    <NavTabs items={["Заявки", "Входящие", "Отчёты"].map((name, i) => ({ label: name, render: <a href={`#${i}`} aria-current={i === current ? "page" : undefined} /> }))} />
  );
  await render(sections(1));
  assert.equal($(".pui-tabs-bar").style.width, "60px");
  letter = 12;
  observed.get(byText("a", "Входящие"))!();
  assert.equal($(".pui-tabs-bar").style.width, "76px");
  await render(sections(2));
  await wait(0);
  assert(!observed.has(byText("a", "Входящие")));
  assert(observed.has(byText("a", "Отчёты")));
  vi.unstubAllGlobals();
});

test("Kbd это элемент kbd", async () => {
  await render(<Kbd className="own">Esc</Kbd>);
  assert.equal(text($("kbd.pui-kbd.own")), "Esc");
});

test("Button и IconButton с href это ссылка, недоступная остаётся кнопкой", async () => {
  await render(
    <>
      <Button href="https://app.pachca.com/chats/1">Написать</Button>
      <IconButton icon="message-circle" label="Личка" href="https://app.pachca.com/chats/2" />
      <Button href="https://app.pachca.com/chats/3" disabled>
        Позже
      </Button>
    </>,
  );
  assert.deepEqual([...document.querySelectorAll("a.pui-button, a.pui-icon-button")].map((a) => a.getAttribute("href")), ["https://app.pachca.com/chats/1", "https://app.pachca.com/chats/2"]);
  assert.equal(document.querySelectorAll("button.pui-button:disabled").length, 1);
});

test("NavTabs: пустые места в списке пропускаются, раздел по условию не оставляет вкладки", async () => {
  const admin = false as boolean;
  await render(<NavTabs ariaLabel="Отделы" items={[{ label: "Мои", render: <a href="#mine" /> }, admin && { label: "Настройки", render: <a href="#settings" /> }, null, undefined, { label: "Все", render: <a href="#all" /> }]} />);
  assert.equal($("nav").getAttribute("aria-label"), "Отделы");
  assert.deepEqual(all("a").map(text), ["Мои", "Все"]);
  assert.deepEqual(all(".pui-tabs-list > *").map((one) => one.className), ["pui-tab", "pui-tab", "pui-tabs-bar"]);
});

test("IconButton danger: красный значок при любом tone", async () => {
  await render(
    <>
      <IconButton icon="trash" label="Удалить" danger />
      <IconButton icon="trash" label="Удалить всё" danger tone="primary" size={36} />
    </>,
  );
  assert.deepEqual(all("button").map((one) => one.className), ["pui-icon-button pui-icon-button-md pui-icon-button-danger", "pui-icon-button pui-icon-button-lg pui-icon-button-danger"]);
});

test("MessageInput: пока промис не завершился, кнопка крутится и второй раз не отправить; отказ оставляет текст и показывает уведомление", async () => {
  let finish: (error?: Error) => void = () => {};
  const onSend = vi.fn<() => Promise<unknown>>(() => new Promise<void>((resolve, reject) => (finish = (error) => (error ? reject(error) : resolve()))));
  await render(<MessageInput onSend={onSend} />);
  const area = $("textarea") as HTMLTextAreaElement;
  assert.equal(area.getAttribute("aria-label"), "Сообщение");
  const write = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const enter = () => act(async () => void area.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
  await write("Счёт оплачен");
  await enter();
  const button = $(".pui-message-input-send") as HTMLButtonElement;
  assert.equal(button.getAttribute("aria-busy"), "true");
  assert.equal(button.disabled, true);
  // Сначала значок улетает (кнопка остаётся синей), потом на его месте крутится ожидание
  assert.equal(button.getAttribute("data-flying"), "");
  assert(button.querySelector(".pui-message-input-plane"));
  await act(async () => void (await new Promise((done) => setTimeout(done, 340))));
  assert.equal(button.getAttribute("data-flying"), null);
  assert(button.querySelector(".pui-spinner"));
  await enter();
  assert.equal(onSend.mock.calls.length, 1);
  assert.equal(area.value, "Счёт оплачен");
  await act(async () => finish(new Error("нет")));
  assert.equal(area.value, "Счёт оплачен");
  assert.equal(button.getAttribute("aria-busy"), null);
  assert.deepEqual(toasts(), ["Не получилось. Повторите"]);
  const closed = { code: "closed", message: "Обсуждение закрыто" };
  onSend.mockResolvedValueOnce(err(closed));
  await enter();
  assert.equal(area.value, "Счёт оплачен");
  assert.ok(toasts().includes(closed.message));
  assert.equal(errors.pop(), closed);
  await enter();
  await act(async () => finish());
  assert.equal(onSend.mock.calls.length, 3);
  assert.equal(area.value, "");
});
