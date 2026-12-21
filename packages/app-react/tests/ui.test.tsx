import { afterEach, expect, test, vi } from "vitest";
import { StrictMode, act, useState, type ComponentProps, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as ui from "../src/ui/index.js";
import { Banner, Board, BoardCard, Button, Dialog, Form, FormDialog, IconButton, Input, Menu, Page, Select, Table, confirm, useForm } from "../src/ui/index.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pause = (ms = 0) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const cleanups: (() => void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) act(cleanup);
  await pause(20);
  vi.restoreAllMocks();
});

async function render(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(<StrictMode>{node}</StrictMode>));
  cleanups.push(() => (root.unmount(), el.remove()));
  return el;
}

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const named = (text: string) => {
  const found = all("button, a").filter((e) => e.textContent === text || e.getAttribute("aria-label") === text);
  expect(found.length, text).toBeGreaterThan(0);
  return found[found.length - 1]!;
};
const click = async (element: HTMLElement) => {
  await act(async () => element.click());
  await pause(30);
};
const type = (input: HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

/** Ссылка роутера: адрес свойством, переход отменяет обычный. */
const Link = ({ to, onClick, ...rest }: ComponentProps<"a"> & { to: string }) => (
  <a
    {...rest}
    href={to}
    onClick={(event) => {
      onClick?.(event);
      event.preventDefault();
    }}
  />
);

test("из @pachca/app-react/ui видно всё, что обещано, и ничего лишнего", () => {
  expect(Object.keys(ui).sort()).toEqual(
    [
      ["Page", "Toolbar", "Stack", "Row", "Grid", "Split", "Heading", "Text", "Divider", "Markdown", "ExpandableText", "plural"],
      ["Button", "IconButton", "Menu", "Tooltip", "Popover", "Notifications", "Kbd", "CopyButton", "ButtonGroup"],
      ["Tabs", "NavTabs", "Accordion", "Collapsible", "Breadcrumb", "Sidebar"],
      ["useForm", "Form", "FormDialog", "Field", "Input", "Textarea", "NumberInput", "ListInput", "ColorPicker", "Slider", "RangeSlider", "CopyField", "SearchInput", "DateInput", "DateRangeInput", "TimeInput", "today", "addDays"],
      ["Select", "MultiSelect", "PeopleSelect", "PeopleMultiSelect", "Checkbox", "Switch", "RadioGroup", "Segments", "FileInput"],
      ["List", "ListItem", "LoadMore", "Pagination", "Table", "Board", "BoardCard", "Card", "SettingsRow", "Facts", "Stat", "Progress", "BarList", "Steps", "Poll"],
      ["Whiteboard", "WhiteboardPreview", "WhiteboardTemplateInput", "Widget", "whiteboardVotes", "applyWhiteboardChanges", "copyWhiteboardItems"],
      ["Badge", "Counter", "Tag", "Dot", "Avatar", "AvatarGroup", "Person", "PersonCard", "EmojiIcon"],
      ["BarChart", "LineChart", "DonutChart", "PieChart", "RadialChart", "RadarChart", "Sparkline", "Heatmap"],
      ["Calendar", "calendarRange", "weekStart"],
      ["Dialog", "Sheet", "Drawer", "Command", "ContextMenu", "HoverCard", "OtpInput", "Carousel", "CodeBlock", "Message", "Bubble", "MessageDivider", "MessageInput", "Attachment", "Gallery", "Lightbox", "MessageList", "ActivityLog", "Questionnaire", "confirm", "toast", "Banner", "Empty", "Loading", "Spinner", "Skeleton", "ErrorScreen", "errorText", "Icon"],
    ]
      .flat()
      .sort()
  );
});

test("plural: число со словом в форме для 1, 2 и 5, с 11–14 форма для 5", () => {
  const requests = (n: number) => ui.plural(n, "заявка", "заявки", "заявок");
  expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 1002].map(requests)).toEqual([
    "0 заявок",
    "1 заявка",
    "2 заявки",
    "4 заявки",
    "5 заявок",
    "11 заявок",
    "12 заявок",
    "14 заявок",
    "21 заявка",
    "22 заявки",
    "25 заявок",
    "101 заявка",
    "111 заявок",
    "1002 заявки",
  ]);
});

test("Button и IconButton ссылкой: адрес и обработчик работают, промис показан, отказ становится уведомлением", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  let fail = (_: Error) => {};
  const onClick = vi.fn(() => new Promise<void>((_, reject) => (fail = reject)));
  await render(
    <>
      <Button render={<Link to="/new" />} onClick={onClick}>
        Заявка
      </Button>
      <IconButton icon="settings" label="Настройки" render={<Link to="/settings" />} onClick={onClick} />
    </>
  );
  for (const name of ["Заявка", "Настройки"]) {
    const link = named(name);
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("type")).toBeNull();
    onClick.mockClear();
    await click(link);
    await click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(link.getAttribute("aria-busy")).toBe("true");
    await act(async () => fail(new Error("x")));
    expect(link.getAttribute("aria-busy")).toBeNull();
  }
  expect(all(".pui-toast").some((t) => t.textContent?.includes("Не получилось"))).toBe(true);
});

test("недоступная ссылка это недоступная кнопка: по ней не перейти и с клавиатуры", async () => {
  await render(
    <>
      <Button disabled render={<Link to="/new" />}>
        Заявка
      </Button>
      <IconButton disabled icon="settings" label="Настройки" render={<Link to="/settings" />} />
    </>
  );
  for (const name of ["Заявка", "Настройки"]) {
    expect(named(name).tagName).toBe("BUTTON");
    expect((named(name) as HTMLButtonElement).disabled).toBe(true);
  }
});

test("кнопка отправки: на экране первая, в окне последняя", async () => {
  const names = () => all(".pui-form-actions").map((row) => [...row.querySelectorAll("button")].map((b) => b.textContent));
  await render(
    <Form submit="Сохранить" onSubmit={() => {}} actions={<Button>Сбросить</Button>}>
      <Input label="Название" value="" onChange={() => {}} />
    </Form>
  );
  await render(
    <FormDialog title="Заявка" submit="Создать" onSubmit={() => {}} onClose={() => {}}>
      <Input label="Название" value="" onChange={() => {}} />
    </FormDialog>
  );
  expect(names()).toEqual([
    ["Сохранить", "Сбросить"],
    ["Отменить", "Создать"],
  ]);
});

test("отказ в onClose у Dialog не пропадает", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const onClose = vi.fn(() => Promise.reject(new Error("x")));
  await render(<Dialog title="Окно" onClose={onClose} />);
  await click(named("Закрыть"));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(console.error).toHaveBeenCalled();
});

interface Row {
  id: string;
  title: string;
  status: "new" | "done";
}

function App() {
  const [rows, setRows] = useState<Row[]>([
    { id: "1", title: "Монитор", status: "new" },
    { id: "2", title: "Стол", status: "done" },
  ]);
  const [adding, setAdding] = useState(false);
  const form = useForm({ title: "", status: "" as Row["status"] | "" });
  const remove = async (row: Row) => {
    if (!(await confirm({ title: "Удаление заявки", confirm: "Удалить", danger: true }))) return;
    setRows((now) => now.filter((one) => one.id !== row.id));
  };
  return (
    <Page actions={<Button onClick={() => setAdding(true)}>Заявка</Button>}>
      <Banner>Две заявки</Banner>
      <Table
        ariaLabel="Заявки"
        rows={rows}
        rowKey={(row) => row.id}
        columns={[
          { title: "Название", cell: (row) => row.title },
          {
            title: "Действия",
            hideTitle: true,
            cell: (row) => <Menu trigger={<IconButton icon="ellipsis" label={`Действия: ${row.title}`} />} items={[{ label: "Удалить", danger: true, onSelect: () => remove(row) }]} />,
          },
        ]}
      />
      <Board
        ariaLabel="Доска"
        items={rows}
        columns={[
          { id: "new", title: "Новые" },
          { id: "done", title: "Готово" },
        ]}
        columnOf={(row) => row.status}
        itemKey={(row) => row.id}
        card={(row) => <BoardCard title={row.title} />}
      />
      {adding && (
        <FormDialog
          title="Новая заявка"
          submit="Создать"
          onClose={() => setAdding(false)}
          onSubmit={async () => {
            await Promise.resolve();
            setRows((now) => [...now, { id: "3", title: form.values.title, status: "new" }]);
          }}
        >
          <Input label="Название" required {...form.field("title")} />
          <Select label="Состояние" options={{ new: "Новая", done: "Готово" }} {...form.field("status")} />
        </FormDialog>
      )}
    </Page>
  );
}

test("экран целиком: создать в окне, удалить из меню через confirm", async () => {
  vi.spyOn(console, "error");
  await render(<App />);
  const titles = () => all("tbody tr td:first-child").map((cell) => cell.textContent);

  await click(named("Заявка"));
  expect(all('[role="dialog"]')).toHaveLength(1);
  await click(named("Создать"));
  expect(all(".pui-field-error").map((e) => e.textContent)).toEqual(["Пожалуйста, заполните это поле"]);
  await type(all('[role="dialog"] input')[0] as HTMLInputElement, "Кресло");
  await click(named("Создать"));
  expect(all('[role="dialog"]')).toHaveLength(0);
  expect(titles()).toEqual(["Монитор", "Стол", "Кресло"]);

  const openMenu = async () => {
    await click(named("Действия: Стол"));
    const item = all('[role="menuitem"]').find((e) => e.textContent === "Удалить")!;
    await click(item);
  };
  await openMenu();
  expect(all('[role="dialog"], [role="alertdialog"]')).toHaveLength(1);
  await click(named("Отменить"));
  expect(titles()).toEqual(["Монитор", "Стол", "Кресло"]);
  await openMenu();
  await click(named("Удалить"));
  expect(titles()).toEqual(["Монитор", "Кресло"]);
  expect(console.error).not.toHaveBeenCalled();
});
