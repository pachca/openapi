import assert from "node:assert/strict";
import { afterEach, beforeAll, beforeEach, test, vi } from "vitest";
import { StrictMode, act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Avatar } from "../src/ui/Avatar.tsx";
import { Button } from "../src/ui/Button.tsx";
import { CopyButton } from "../src/ui/CopyButton.tsx";
import { CopyField } from "../src/ui/CopyField.tsx";
import { ExpandableText } from "../src/ui/ExpandableText.tsx";
import { Markdown } from "../src/ui/Markdown.tsx";
import { Person } from "../src/ui/Person.tsx";
import { PersonCard, type PersonCardPerson } from "../src/ui/PersonCard.tsx";
import { ICONS } from "../src/ui/icons.ts";
import { CodeBlock } from "../src/ui/CodeBlock.tsx";
import { loadHighlighter } from "../src/ui/internal/highlight.ts";
import { renderMarkdown } from "../src/ui/internal/markdown.tsx";
import { fitTags } from "../src/ui/internal/fitTags.ts";
import { lastSeenText, statusLineText, statusUntilText } from "../src/ui/internal/presence.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Раскраска кода грузится заранее: блоки кода раскрашены с первого кадра, и загрузка не приходит посреди другого теста
beforeAll(() => loadHighlighter(), 30_000);

let root: Root;
let place: HTMLElement;
let errors: unknown[];
let warnings: unknown[];

beforeEach(() => {
  errors = [];
  warnings = [];
  vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args[0]));
  vi.spyOn(console, "warn").mockImplementation((...args) => void warnings.push(args[0]));
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
});

afterEach(async () => {
  vi.useRealTimers();
  await act(async () => root.unmount());
  await wait(20);
  assert.deepEqual(errors.filter((e) => !(e instanceof Error) || e.message !== "нет"), []);
  for (const close of all(".pui-toast:not([data-leaving]) > .pui-icon-button")) await press(close);
  if (all(".pui-toast").length > 0) await wait(550);
  place.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => act(async () => root.render(<StrictMode>{node}</StrictMode>));
const wait = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const all = (selector: string, inside: ParentNode = document) => [...inside.querySelectorAll<HTMLElement>(selector)];
const $ = (selector: string, inside: ParentNode = document) => {
  const found = inside.querySelector<HTMLElement>(selector);
  assert(found, `нет ${selector}`);
  return found;
};
const text = (el: Node | null | undefined) => el?.textContent ?? "";
const focused = () => document.activeElement as HTMLElement;
const toasts = () => all(".pui-toast:not([data-leaving]) p").map(text);
const iconOf = (el: Element) => $("svg path", el).getAttribute("d");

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
const md = (source: string, props: Partial<Parameters<typeof Markdown>[0]> = {}) => render(<Markdown text={source} {...props} />);
/** Блоки текста без пустых строк между ними */
const blocks = () => [...$(".pui-md").children].filter((el) => !el.classList.contains("pui-md-blank")) as HTMLElement[];
/** Копирование командой: что скопировано и получилось ли. */
function stubCopy(result: boolean) {
  const copied: string[] = [];
  const exec = vi.fn((command: string) => {
    const area = document.querySelector("textarea");
    if (command === "copy" && area) copied.push(area.value);
    return result;
  });
  Object.defineProperty(document, "execCommand", { value: exec, configurable: true, writable: true });
  return { copied, exec };
}

// ───────────────────────────── Markdown: блоки

test("Markdown: абзацы, перенос строки, заголовки ниже заголовка карточки", async () => {
  await md("# Итоги\n\nПервая строка\nвторая строка\n\n## Детали\n### Мелкое\n#Без пробела");
  const root = $(".pui-md");
  // Пустая строка между блоками остаётся пустой строкой, как в сообщении Пачки, без неё блоки вплотную
  assert.deepEqual(
    [...root.children].map((el) => el.tagName),
    ["H3", "DIV", "P", "DIV", "H4", "H5", "P"]
  );
  assert.deepEqual(all(".pui-md-blank", root).map((el) => el.innerHTML), ["<br>", "<br>"]);
  assert.equal($("h3").className, "pui-md-h1");
  assert.equal($("h4").className, "pui-md-h2");
  assert.equal($("h5").className, "pui-md-h3");
  assert.equal(all("p", root)[0]!.innerHTML, "Первая строка<br>вторая строка");
  assert.equal(text(all("p", root)[1]), "#Без пробела");
});

test("Markdown: выделение, зачёркивание, код в строке, экранирование", async () => {
  await md("**жирный** *курсив* _тоже_ ~~старое~~ `код` \\*не курсив\\* __и жирный__ ``a`b``");
  const p = $(".pui-md p");
  assert.equal(text($("strong", p)), "жирный");
  assert.deepEqual(all("em", p).map(text), ["курсив", "тоже"]);
  assert.equal(text($("s", p)), "старое");
  assert.deepEqual(all("code.pui-md-code", p).map(text), ["код", "a`b"]);
  assert.equal(all("strong", p)[1]!.textContent, "и жирный");
  assert(text(p).includes("*не курсив*"));
});

test("Markdown: вложенное выделение и подчёркивания внутри слова", async () => {
  await md("**a *b* c** snake_case_name a_b_c ***оба*** **не закрыт");
  const p = $(".pui-md p");
  assert.equal($("strong", p).innerHTML, "a <em>b</em> c");
  assert(text(p).includes("snake_case_name a_b_c"));
  assert.equal(all("em > strong", p).map(text).join(), "оба");
  assert(text(p).endsWith("**не закрыт"));
});

test("Markdown: списки, вложенность, номер начала, задачи", async () => {
  await md("1. Первый\n2. Второй\n   - вложенный\n     - глубже\n3. Третий\n\n7) седьмой\n8) восьмой\n\n- [x] Готово\n- [ ] Не готово\n\n* a\n* b\n\n98. a\n99. b\n100. c");
  const [ol, seventh, tasks, plain, wide] = blocks();
  assert.equal(ol!.tagName, "OL");
  assert.equal(all(":scope > li", ol!).length, 3);
  assert.equal(text($("li > ul > li", ol!).firstChild), "вложенный");
  assert.equal(all("ul ul li", ol!).length, 1);
  assert.equal(seventh!.getAttribute("start"), "7");
  assert(tasks!.classList.contains("pui-md-tasks"));
  const [done, todo] = all("li.pui-md-task", tasks!);
  assert(done!.querySelector(".pui-md-box[data-checked]"));
  assert.equal(text($(".pui-hidden", done!)).trim(), "Выполнено");
  assert.equal(text($(".pui-hidden", todo!)).trim(), "Не выполнено");
  assert.equal($(".pui-md-box", done!).getAttribute("aria-hidden"), "true");
  assert.equal(plain!.className, "pui-md-ul");
  assert.equal(wide!.getAttribute("data-wide"), "3");
});

test("Markdown: пункт с выделением и вложенным списком или вторым абзацем без повторных ключей", async () => {
  await md("- **A**\n  - b\n\n- [x] **A**\n\n  b");
  const [list, tasks] = blocks();
  assert.equal(text($("li > strong", list!)), "A");
  assert.equal(text($("li > ul > li", list!)), "b");
  assert.equal(text($(".pui-md-task-text > strong", tasks!)), "A");
  assert.equal(text($(".pui-md-task-text > p", tasks!)), "b");
  assert.deepEqual(errors, []);
});

test("Markdown: цитата, черта, блок кода с языком и без", async () => {
  await md("> Цитата **важная**\n> вторая строка\n\n---\n\n```ts\nconst a = 1;\n  отступ\n```\n\n~~~\nтекст\n~~~\n\n```python\nprint(1)");
  const [quote, hr, ts, plain, py] = blocks();
  assert.equal(quote!.tagName, "BLOCKQUOTE");
  assert.equal($("p", quote!).innerHTML, "Цитата <strong>важная</strong><br>вторая строка");
  // Кавычки Пачки в углу цитаты: украшение, диктор их не читает
  assert.equal($("svg.pui-md-quote-mark", quote!).getAttribute("aria-hidden"), "true");
  assert.equal($("svg.pui-md-quote-mark", quote!).getAttribute("viewBox"), "0 0 20 20");
  assert.equal(hr!.tagName, "HR");
  assert.equal(text($(".pui-md-lang", ts!)), "TypeScript");
  assert.equal(text($("pre code", ts!)), "const a = 1;\n  отступ");
  assert.deepEqual(all("button", ts!).map((button) => button.getAttribute("aria-label")), ["Переносить строки", "Скопировать код"]);
  // Длинную строку прокручивают и с клавиатуры, как у CodeBlock
  assert.equal($("pre", ts!).getAttribute("tabindex"), "0");
  assert.equal($("pre", ts!).getAttribute("aria-label"), "Код");
  assert.equal(text($(".pui-md-lang", plain!)), "Текст");
  // Незакрытый блок идёт до конца текста
  assert.equal(text($(".pui-md-lang", py!)), "Python");
  assert.equal(text($("pre", py!)), "print(1)");
});

test("Markdown: таблица с выравниванием и экранированной чертой", async () => {
  await md("Цены:\n| Позиция | Кол-во | Цена |\n|:--|:-:|--:|\n| Ноутбук | 3 | 124 990 ₽ |\n| a \\| b | 1 |");
  const table = $(".pui-md-table table");
  assert.equal(text($(".pui-md p")), "Цены:");
  assert.deepEqual(all("th", table).map((th) => th.dataset.align ?? ""), ["left", "center", "right"]);
  assert.deepEqual(all("tbody tr", table).map((tr) => all("td", tr).map(text)), [
    ["Ноутбук", "3", "124 990 ₽"],
    ["a | b", "1", ""],
  ]);
});

// ───────────────────────────── Markdown: ссылки и безопасность

test("Markdown: ссылки открываются отдельно, подсказка с адресом, если текст другой", async () => {
  await md("[Договор](https://example.com/doc \"Заголовок\") <https://example.com/a> https://example.com/b?x=1). и (https://example.com/c) почта anna@example.com, <buh@example.com> mailto:x");
  const links = all("a");
  assert.deepEqual(
    links.map((a) => [text(a), a.getAttribute("href")]),
    [
      ["Договор", "https://example.com/doc"],
      ["https://example.com/a", "https://example.com/a"],
      ["https://example.com/b?x=1", "https://example.com/b?x=1"],
      ["https://example.com/c", "https://example.com/c"],
      ["anna@example.com", "mailto:anna@example.com"],
      ["buh@example.com", "mailto:buh@example.com"],
    ]
  );
  for (const a of links) {
    assert.equal(a.getAttribute("target"), "_blank");
    assert.equal(a.getAttribute("rel"), "noopener noreferrer nofollow");
  }
  assert.equal(links[0]!.title, "https://example.com/doc");
  assert.equal(links[1]!.hasAttribute("title"), false);
});

test("Markdown: опасные адреса остаются текстом", async () => {
  const bad = ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "<java\tscript:alert(1)>", "<java\nscript:alert(1)>", "data:text/html,<b>x</b>", "vbscript:x", "file:///etc/passwd", "/relative", "//evil.example", "http://"];
  await md(bad.map((href, i) => `[ссылка${i}](${href})`).join("\n\n"));
  assert.equal(all("a").length, 0);
  assert.equal(all(".pui-md p").length, bad.length);
  all(".pui-md p").forEach((p, i) => assert(text(p).startsWith(`ссылка${i}`) || text(p).startsWith(`[ссылка${i}]`), text(p)));
  await md("[x](java\tscript:alert(1)) <javascript:alert(1)> javascript:alert(1)");
  assert.equal(all("a").length, 0);
});

test("Markdown: HTML показывается текстом, картинка не грузится", async () => {
  await md('<script>alert(1)</script> <b>жирный</b> <img src=x onerror=alert(1)>\n\n![схема](https://example.com/a.png) ![](https://example.com/b.png) ![x](javascript:alert(1))');
  assert.equal(all("script, b, img").length, 0);
  assert.equal(text($(".pui-md p")), "<script>alert(1)</script> <b>жирный</b> <img src=x onerror=alert(1)>");
  assert.deepEqual(
    all("a").map((a) => [text(a), a.getAttribute("href")]),
    [
      ["схема", "https://example.com/a.png"],
      ["https://example.com/b.png", "https://example.com/b.png"],
    ]
  );
});

// ───────────────────────────── Markdown: упоминания

test("Markdown: упоминание открывает сотрудника, своё фиолетовое, всех не нажать", async () => {
  const seen: string[] = [];
  await md("@anna, @Boris и @all, почта a@b.c, (@vera.k.)", { me: "@boris", onMention: (nick) => void seen.push(nick) });
  const mentions = all(".pui-md-mention");
  assert.deepEqual(
    mentions.map((m) => [m.tagName, text(m)]),
    [
      ["BUTTON", "@anna"],
      ["BUTTON", "@Boris"],
      ["SPAN", "@all"],
      ["BUTTON", "@vera.k"],
    ]
  );
  assert(mentions[1]!.classList.contains("pui-md-mention-me"));
  assert(!mentions[0]!.classList.contains("pui-md-mention-me"));
  assert.equal(mentions[0]!.getAttribute("type"), "button");
  await press(mentions[0]!);
  assert.deepEqual(seen, ["anna"]);
});

test("Markdown: без обработчика упоминание только подсвечено, отказ обработчика уведомлением", async () => {
  await md("Привет, @anna");
  assert.equal($(".pui-md-mention").tagName, "SPAN");
  await md("Привет, @anna", { onMention: () => Promise.reject(new Error("нет")) });
  await press($("button.pui-md-mention"));
  await wait(10);
  assert.deepEqual(toasts(), ["Не получилось. Повторите"]);
});

// ───────────────────────────── Markdown: края

test("Markdown: пустой текст ничего не рисует, sm меняет класс, свой класс принят", async () => {
  await md("  \n\t ");
  assert.equal(place.innerHTML, "");
  await md("текст", { size: "sm", className: "own" });
  assert.equal($(".pui-md").className, "pui-md pui-md-sm own");
});

test("Markdown: блок кода копируется кнопкой", async () => {
  const { copied } = stubCopy(true);
  await md("```sh\nbun install\n```");
  await press($(".pui-md-pre .pui-copy"));
  await wait(0);
  assert.deepEqual(copied, ["bun install"]);
  // Уведомление называет скопированное, как в вебе
  assert.deepEqual(toasts(), ["Сниппет кода скопирован"]);
});

test("Markdown: перенос строк кода один на все блоки и запомнен, как в вебе", async () => {
  localStorage.removeItem("pachca:wrap-code");
  await md("```sh\nbun install\n```\n\n```\nдругой\n```");
  const blocks = all(".pui-md-pre");
  assert.deepEqual(blocks.map((block) => block.hasAttribute("data-wrap")), [false, false]);
  await press($(".pui-md-wrap", blocks[0]!));
  assert.deepEqual(blocks.map((block) => block.hasAttribute("data-wrap")), [true, true]);
  assert.equal($(".pui-md-wrap", blocks[1]!).getAttribute("aria-label"), "Не переносить строки");
  assert.equal(localStorage.getItem("pachca:wrap-code"), "true");
  await press($(".pui-md-wrap", blocks[1]!));
  assert.deepEqual(blocks.map((block) => block.hasAttribute("data-wrap")), [false, false]);
  assert.equal(localStorage.getItem("pachca:wrap-code"), "false");
});

test("Markdown: пустые строки как в сообщении: каждая пустая строка остаётся, по краям не в счёт", async () => {
  await md("a\n\n\nb");
  assert.deepEqual([...$(".pui-md").children].map((el) => el.tagName), ["P", "DIV", "P"]);
  assert.equal($(".pui-md-blank").innerHTML, "<br><br>");
  assert.equal($(".pui-md-blank").getAttribute("aria-hidden"), "true");
  await md("\n\nтекст\n\n");
  assert.deepEqual([...$(".pui-md").children].map((el) => el.tagName), ["P"]);
  await md("> раз\n>\n> два");
  assert.deepEqual([...$("blockquote").children].map((el) => el.tagName), ["P", "DIV", "P", "svg"]);
  await md("- a\n\nТекст\n- b\nстрока сразу под списком");
  assert.deepEqual([...$(".pui-md").children].map((el) => el.tagName), ["UL", "DIV", "P", "UL"]);
  assert.equal(text($(".pui-md > ul:last-child > li")), "b\nстрока сразу под списком".replace("\n", ""));
});

test("Markdown: блок ```bash раскрашен, подпись Bash", async () => {
  await md("Установка:\n```bash\nnpm install --save lowlight # пакет\n```");
  assert.equal(text($(".pui-md-lang")), "Bash");
  assert(all("pre code [class^=hljs]").length > 0);
  assert.equal(text($(".pui-md-pre .hljs-comment")), "# пакет");
  assert.equal(text($("pre code")), "npm install --save lowlight # пакет");
});

test("Markdown: код в строке копируется нажатием, как в Пачке, но не из ссылки и не при выделении", async () => {
  const { copied } = stubCopy(true);
  await md("Команда `bun install` здесь и [`код`](https://example.com)");
  const [code, linked] = all(".pui-md-code");
  await press(code!);
  await wait(0);
  assert.deepEqual(copied, ["bun install"]);
  assert.deepEqual(toasts(), ["Скопировано в буфер обмена"]);
  // Ссылка в тесте никуда не переходит
  linked!.closest("a")!.addEventListener("click", (event) => event.preventDefault());
  await press(linked!);
  await wait(0);
  assert.deepEqual(copied, ["bun install"]);
  vi.spyOn(document, "getSelection").mockReturnValue({ toString: () => "bun" } as Selection);
  await press(code!);
  await wait(0);
  assert.deepEqual(copied, ["bun install"]);
});

test("Markdown: код в строке без команды и буфера обмена: уведомление об отказе", async () => {
  stubCopy(false);
  vi.stubGlobal("navigator", {});
  await md("Команда `bun install`");
  await press($(".pui-md-code"));
  await wait(10);
  assert.deepEqual(toasts(), ["Не удалось скопировать"]);
});

test("CodeBlock: раскраска как в Пачке: язык из language или угаданный, без языка «Текст», огромный код не раскрашен", async () => {
  await render(<CodeBlock code="const a = 1" language="ts" />);
  assert.equal(text($(".pui-md-lang")), "TypeScript");
  assert.equal(text($(".hljs-keyword")), "const");
  assert.equal(text($(".hljs-number")), "1");
  await render(<CodeBlock code={'{"a":1}'} />);
  assert.equal(text($(".pui-md-lang")), "JSON");
  assert.equal(text($(".hljs-attr")), '"a"');
  await render(<CodeBlock code="текст" />);
  assert.equal(text($(".pui-md-lang")), "Текст");
  assert.equal(all("pre code [class^=hljs]").length, 0);
  // Псевдонимы грамматик и подпись html, а не XML, как у веба
  await render(<CodeBlock code="fun main() = println(1)" language="kt" />);
  assert.equal(text($(".pui-md-lang")), "Kotlin");
  assert(all("pre code [class^=hljs]").length > 0);
  await render(<CodeBlock code="<b>a</b>" language="html" />);
  assert.equal(text($(".pui-md-lang")), "HTML");
  assert(all(".hljs-name").length > 0);
  // Незнакомый язык подписан как есть и не угадывается
  await render(<CodeBlock code="def f(x): return x" language="Cobol" />);
  assert.equal(text($(".pui-md-lang")), "Cobol");
  assert.equal(all("pre code [class^=hljs]").length, 0);
  // Угаданный по коду язык, как detectCodeLanguage веба
  await render(<CodeBlock code={"import os\nfrom pathlib import Path\n\ndef main() -> None:\n    print(Path.cwd())"} />);
  assert.equal(text($(".pui-md-lang")), "Python");
  const huge = "const a = 1;\n".repeat(8_000);
  await render(<CodeBlock code={huge} language="ts" />);
  assert.equal(all("pre code [class^=hljs]").length, 0);
  assert.equal(text($("pre code")), huge);
  // CodeBlock не выше 500 (класс), блок кода в Markdown во всю высоту
  assert.equal($(".pui-md-pre").className, "pui-md-pre pui-code-block");
  await md("```\nx\n```");
  assert.equal($(".pui-md-pre").classList.contains("pui-code-block"), false);
}, 20_000);

test("Markdown: девять уровней списка и цитат не ломают разбор, глубже текст", async () => {
  const list = Array.from({ length: 12 }, (_, level) => `${"  ".repeat(level)}- уровень ${level + 1}`).join("\n");
  await md(`${list}\n\n${">".repeat(30)} глубоко`);
  const lists = all("ul");
  assert.equal(Math.max(...lists.map((ul) => { let depth = 0; for (let el: Element | null = ul; el; el = el.parentElement?.closest("ul") ?? null) depth += 1; return depth; })), 8);
  assert(text($(".pui-md")).includes("уровень 12"));
  assert.equal(all("blockquote blockquote blockquote blockquote blockquote blockquote blockquote blockquote").length, 1);
  assert.equal(all("blockquote blockquote blockquote blockquote blockquote blockquote blockquote blockquote blockquote").length, 0);
});

test("Markdown: испорченный и огромный текст разбирается быстро", async () => {
  const hostile = ["*a".repeat(20_000), "[".repeat(40_000), "`".repeat(3) + "x`".repeat(20_000), "_a ".repeat(15_000), "[a](b \"".repeat(8_000), "@".repeat(40_000), " ".repeat(40_000) + "x\n", "<".repeat(40_000)];
  for (const source of hostile) {
    const started = performance.now();
    renderMarkdown(source, { me: undefined, onMention: undefined });
    assert(performance.now() - started < 2000, `долго: ${source.slice(0, 12)}`);
  }
  const huge = "**Строка** с [ссылкой](https://example.com)\n".repeat(500);
  await md(huge);
  assert.equal(all("a").length, 500);
  assert.equal(all("strong").length, 500);
  const plain = ("абзац *без* разметки ".repeat(60) + "\n\n").repeat(90);
  await md(plain);
  assert.equal(all("em").length, 0);
  assert.equal(all(".pui-md p").length, 90);
  assert(warnings.some((w) => String(w).includes("без разметки")));
}, 20_000);

// ───────────────────────────── ExpandableText

/** Высота содержимого в jsdom-подобной среде: задаётся тестом. */
function stubHeight(height: number) {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("pui-expand-body") ? height : 0;
  });
}

test("ExpandableText: короткий текст без кнопки", async () => {
  stubHeight(60);
  await render(<ExpandableText>Короткий текст</ExpandableText>);
  assert.equal(all("button").length, 0);
  assert.equal($(".pui-expand-body").hasAttribute("data-clipped"), false);
  assert.equal($(".pui-expand-body").style.getPropertyValue("--pui-lines"), "4");
});

test("ExpandableText: длинный раскрывается на месте и сворачивается", async () => {
  stubHeight(400);
  await render(
    <ExpandableText lines={3}>
      <p>Длинный текст</p>
    </ExpandableText>
  );
  const body = $(".pui-expand-body");
  const button = $("button.pui-expand-toggle");
  assert.equal(text(button), "Подробнее");
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(button.getAttribute("aria-controls"), body.id);
  assert(body.hasAttribute("data-clipped"));
  await press(button);
  assert.equal(text(button), "Свернуть");
  assert.equal(button.getAttribute("aria-expanded"), "true");
  assert.equal(body.hasAttribute("data-clipped"), false);
  await press(button);
  assert.equal(text(button), "Подробнее");
  assert.equal(focused(), button);
});

test("ExpandableText: своё действие вместо раскрытия", async () => {
  stubHeight(400);
  let more = 0;
  await render(<ExpandableText onMore={() => void (more += 1)}>Длинный текст</ExpandableText>);
  const button = $("button.pui-expand-toggle");
  assert.equal(button.hasAttribute("aria-expanded"), false);
  await press(button);
  assert.equal(more, 1);
  assert.equal(text(button), "Подробнее");
  assert($(".pui-expand-body").hasAttribute("data-clipped"));
});

test("ExpandableText: ссылки под обрезом недоступны, пока текст свёрнут", async () => {
  stubHeight(400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("pui-expand-body") ? 80 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const top = this.id === "low" ? 200 : this.id === "high" ? 20 : 0;
    return { top, bottom: top + 20, left: 0, right: 100, width: 100, height: 20, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
  await render(
    <ExpandableText>
      <a id="high" href="#a">
        видна
      </a>
      <a id="low" href="#b">
        под обрезом
      </a>
    </ExpandableText>
  );
  assert.equal($("#high").hasAttribute("inert"), false);
  assert.equal($("#low").hasAttribute("inert"), true);
  await press($("button.pui-expand-toggle"));
  assert.equal($("#low").hasAttribute("inert"), false);
});

test("ExpandableText: текст стал длиннее, кнопка появилась", async () => {
  let height = 40;
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("pui-expand-body") ? height : 0;
  });
  function App() {
    const [long, setLong] = useState(false);
    return (
      <>
        <button type="button" id="grow" onClick={() => ((height = 400), setLong(true))} />
        <ExpandableText>{long ? "очень длинный" : "коротко"}</ExpandableText>
      </>
    );
  }
  await render(<App />);
  assert.equal(all(".pui-expand-toggle").length, 0);
  await press($("#grow"));
  assert.equal(all(".pui-expand-toggle").length, 1);
});

// ───────────────────────────── CopyButton

test("CopyButton: значок копирует командой и показывает уведомление, значок не меняется, отметка на две секунды, второе нажатие продлевает", async () => {
  const { copied } = stubCopy(true);
  let calls = 0;
  await render(<CopyButton value="https://example.com/invite" label="Скопировать ссылку" onCopy={() => void (calls += 1)} />);
  const button = $("button");
  assert.equal(button.getAttribute("aria-label"), "Скопировать ссылку");
  assert.equal(button.getAttribute("type"), "button");
  assert.equal(iconOf(button), ICONS.copy);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await press(button);
    await act(async () => void (await Promise.resolve()));
    assert.deepEqual(copied, ["https://example.com/invite"]);
    assert.equal(calls, 1);
    assert.equal(button.dataset.copied, "true");
    assert.equal(iconOf(button), ICONS.copy);
    assert.equal(button.getAttribute("aria-label"), "Скопировать ссылку");
    assert.deepEqual(toasts(), ["Скопировано"]);
    assert.equal(all('[role="status"]', place).length, 0);
    await act(async () => void vi.advanceTimersByTime(1500));
    await press(button);
    await act(async () => void (await Promise.resolve()));
    await act(async () => void vi.advanceTimersByTime(1500));
    assert.equal(button.dataset.copied, "true");
    await act(async () => void vi.advanceTimersByTime(600));
    assert.equal(button.hasAttribute("data-copied"), false);
    assert.equal(iconOf(button), ICONS.copy);
    assert.equal(calls, 2);
  } finally {
    vi.useRealTimers();
  }
});

test("CopyButton: временное поле убрано, фокус вернулся, выделение на месте", async () => {
  stubCopy(true);
  await render(
    <>
      <p id="note">Выделенный текст</p>
      <CopyButton value="секрет" />
    </>
  );
  const range = document.createRange();
  range.selectNodeContents($("#note"));
  document.getSelection()!.removeAllRanges();
  document.getSelection()!.addRange(range);
  const button = $("button");
  await press(button);
  await wait(0);
  assert.equal(all("textarea").length, 0);
  assert.equal(focused(), button);
  assert.equal(document.getSelection()!.toString(), "Выделенный текст");
});

test("CopyButton: без команды через буфер обмена браузера, без обоих уведомление", async () => {
  stubCopy(false);
  const written: string[] = [];
  vi.stubGlobal("navigator", { clipboard: { writeText: (value: string) => (written.push(value), Promise.resolve()) } });
  await render(<CopyButton value="токен" variant="button" />);
  const button = $("button");
  assert.equal(text(button), "Скопировать");
  await press(button);
  await wait(0);
  assert.deepEqual(written, ["токен"]);
  assert.equal(text(button), "Скопировано");
  assert.equal(iconOf(button), ICONS.check);
  assert.equal(text($('[role="status"]', place)), "Скопировано");
  assert.deepEqual(toasts(), []);

  vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error("запрещено")) } });
  let calls = 0;
  await render(<CopyButton key="other" value="токен" onCopy={() => void (calls += 1)} />);
  await press($("button.pui-copy"));
  await wait(10);
  assert.deepEqual(toasts(), ["Не удалось скопировать"]);
  assert.equal(calls, 0);
  assert.equal($("button.pui-copy").hasAttribute("data-copied"), false);
});

test("CopyButton: кнопка с подписью держит «Скопировано» 2,5 секунды, во всю ширину по wide, недоступная не копирует", async () => {
  const { copied } = stubCopy(true);
  await render(
    <>
      <CopyButton value="a" variant="button" label="Скопировать ссылку" size="sm" wide />
      <CopyButton value="b" disabled />
    </>
  );
  const [button, off] = all("button");
  assert(button!.classList.contains("pui-button-sm"));
  assert(button!.classList.contains("pui-wide"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await press(button!);
    await act(async () => void (await Promise.resolve()));
    await act(async () => void vi.advanceTimersByTime(2400));
    assert.equal(text(button), "Скопировано");
    await act(async () => void vi.advanceTimersByTime(200));
    assert.equal(text(button), "Скопировать ссылку");
  } finally {
    vi.useRealTimers();
  }
  assert.equal((off as HTMLButtonElement).disabled, true);
  assert.deepEqual(copied, ["a"]);
});

test("CopyButton: copiedLabel называет скопированное в уведомлении у значка и в подписи кнопки", async () => {
  stubCopy(true);
  await render(
    <>
      <CopyButton value="https://example.com" label="Скопировать ссылку" copiedLabel="Ссылка скопирована" />
      <CopyButton value="токен" variant="button" label="Скопировать токен" copiedLabel="Токен скопирован" />
    </>
  );
  const [icon, button] = all("button");
  await press(icon!);
  await wait(0);
  assert.deepEqual(toasts(), ["Ссылка скопирована"]);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await press(button!);
    await act(async () => void (await Promise.resolve()));
    assert.equal(text(button), "Токен скопирован");
    assert.equal(text($('[role="status"]', place)), "Токен скопирован");
    await act(async () => void vi.advanceTimersByTime(2600));
    assert.equal(text(button), "Скопировать токен");
  } finally {
    vi.useRealTimers();
  }
});

// ───────────────────────────── CopyField

test("CopyField: подпись связана с полем, значение только для чтения, кнопка копирует его", async () => {
  const { copied } = stubCopy(true);
  let calls = 0;
  await render(<CopyField label="Адрес вебхука" hint="Вставьте его в настройки сервиса" value="https://example.com/hook/42" mono onCopy={() => void (calls += 1)} />);
  const input = $("input") as HTMLInputElement;
  assert.equal($("label").getAttribute("for"), input.id);
  assert.equal(text($("label")), "Адрес вебхука");
  assert.equal(input.readOnly, true);
  assert.equal(input.value, "https://example.com/hook/42");
  assert(input.classList.contains("pui-copy-field-mono"));
  assert.equal(input.getAttribute("aria-describedby"), `${input.id}-hint`);
  const button = $(".pui-copy-field button");
  assert.equal(button.getAttribute("aria-label"), "Скопировать");
  await press(button);
  await wait(0);
  assert.deepEqual(copied, ["https://example.com/hook/42"]);
  assert.equal(calls, 1);
  assert.equal(button.dataset.copied, "true");
});

test("CopyField: недоступное не копируется, ошибка вместо подсказки", async () => {
  await render(<CopyField label="Токен" value="secret" disabled error="Токен отозван" />);
  const input = $("input") as HTMLInputElement;
  assert.equal(input.disabled, true);
  assert.equal(($(".pui-copy-field button") as HTMLButtonElement).disabled, true);
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.equal(text($(".pui-field-error")), "Токен отозван");
});

// ───────────────────────────── PersonCard

const anna: PersonCardPerson = {
  name: "Анна Смирнова",
  nickname: "anna",
  title: "Руководитель отдела продаж",
  email: "anna@example.com",
  phone: "+7 900 123-45-67",
  status: { emoji: "🏖", title: "В отпуске", until: "2026-12-12T18:00" },
  away: "Вернусь 15 декабря",
  presence: "away",
  tags: ["Продажи", { name: "Москва", color: "#1270E3" }],
  kind: "guest",
};
const card = () => document.querySelector<HTMLElement>(".pui-pcard");

/** «Сейчас» для сроков статуса: 10 декабря 2026, 12:00. Таймеры идут как обычно */
function fixNow() {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 10, 12, 0) });
}

test("PersonCard: открывается нажатием, показывает сотрудника, Esc закрывает", async () => {
  fixNow();
  const seen: boolean[] = [];
  await render(
    <PersonCard person={anna} onOpenChange={(open) => void seen.push(open)}>
      <Person name="Анна Смирнова" />
    </PersonCard>
  );
  const trigger = $(".pui-pcard-trigger");
  assert.equal(trigger.tagName, "SPAN");
  assert.equal(trigger.getAttribute("role"), "button");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  await press(trigger);
  await wait(60);
  const popup = card()!;
  assert(popup);
  assert.equal(popup.getAttribute("role"), "dialog");
  assert.equal(popup.getAttribute("aria-label"), "Анна Смирнова");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(text($(".pui-pcard-name", popup)), "Анна Смирнова");
  assert(all(".pui-pcard-muted", popup).some((el) => text(el) === "@anna"));
  assert.equal(text($(".pui-pcard-title", popup)), "Руководитель отдела продаж");
  const emoji = $(".pui-status-emoji", popup);
  assert.equal(text(emoji), "🏖");
  assert.equal(emoji.getAttribute("aria-label"), "Статус: В отпуске, до 12.12 18:00");
  // Без наведения (телефон) название и срок написаны рядом словами строки веба (getUserStatusTitle: день без времени),
  // с мышью их прячет CSS и показывает подсказка
  assert.equal(text($(".pui-status-text", popup)), "В отпуске до 12.12");
  assert.equal(text($(".pui-pcard-away", popup)), "Вернусь 15 декабря");
  assert.deepEqual(all(".pui-pcard-contacts p", popup).map(text), ["anna@example.com", "+7 900 123-45-67"]);
  const tags = all(".pui-pcard-tags > .pui-tag", popup);
  assert.deepEqual(tags.map(text), ["Продажи", "Москва"]);
  // Тег без цвета бледный, как в списке тегов профиля веба (UserCustomTags.tsx), а не прозрачный, как в карточке веба
  assert.equal($(".pui-dot", tags[0]!).style.getPropertyValue("--pui-own"), "var(--pui-accent-elevated)");
  assert.equal($(".pui-dot", tags[1]!).style.getPropertyValue("--pui-own"), "#1270E3");
  // Ширины нет (страница не разложена): видны все теги, без «+N»
  assert.equal(popup.querySelector(".pui-pcard-tags > .pui-pcard-more"), null);
  // Как в Пачке: имя, для диктора «нет на месте», статус, затем «Гость»
  assert.deepEqual(
    [...$(".pui-pcard-line", popup).children].map((el) => el.className),
    ["pui-pcard-name", "pui-hidden", "pui-status", "pui-badge pui-badge-gray"]
  );
  assert.equal(text($(".pui-pcard-line > .pui-hidden", popup)), ", нет на месте");
  // Аватар 60 с жёлтой точкой, как аватар карточки сотрудника веба (size n)
  assert.equal($(".pui-avatar-60", popup).dataset.presence, "away");
  // Название и срок статуса в подсказке под указателем
  await act(async () => void emoji.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })));
  await wait(350);
  assert.deepEqual(all(".pui-tip:not([data-leaving])").map(text), ["🏖В отпускедо 12.12 18:00"]);
  await act(async () => void emoji.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: document.body })));
  await key("Escape");
  await wait(200);
  assert.equal(card(), null);
  assert.deepEqual(seen, [true, false]);
});

test("PersonCard: фокус с клавиатуры открывает через 450 мс, фокус остаётся на имени", async () => {
  await render(
    <PersonCard person={anna}>
      <span>Анна</span>
    </PersonCard>
  );
  const trigger = $(".pui-pcard-trigger");
  assert.equal(trigger.tagName, "SPAN");
  assert.equal(text(trigger), "Анна");
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await key("Tab", document.body);
    await act(async () => trigger.focus());
    await act(async () => void vi.advanceTimersByTime(400));
    assert.equal(card(), null);
    await act(async () => void vi.advanceTimersByTime(100));
  } finally {
    vi.useRealTimers();
  }
  await wait(60);
  assert(card());
  assert.equal(focused(), trigger);
  await key("Escape");
  await wait(200);
  assert.equal(card(), null);
  assert.equal(focused(), trigger);
});

test("PersonCard: фокус мышью не открывает, уход фокуса закрывает открытую с клавиатуры", async () => {
  await render(
    <>
      <PersonCard person={anna}>
        <span>Анна</span>
      </PersonCard>
      <button type="button" id="next">
        Дальше
      </button>
    </>
  );
  const trigger = $(".pui-pcard-trigger");
  await act(async () => void document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  await act(async () => trigger.focus());
  await wait(500);
  assert.equal(card(), null);
  await act(async () => trigger.blur());
  await key("Tab", document.body);
  await act(async () => trigger.focus());
  await wait(520);
  assert(card());
  await act(async () => $("#next").focus());
  await wait(200);
  assert.equal(card(), null);
});

test("PersonCard: кнопка внизу делает своё и закрывает карточку", async () => {
  let wrote = 0;
  await render(
    <PersonCard person={anna} actions={<Button onClick={() => void (wrote += 1)}>Написать</Button>}>
      <Avatar name="Анна Смирнова" />
    </PersonCard>
  );
  // Имя покажет сама карточка: у аватара внутри своей подсказки нет
  const avatar = $(".pui-pcard-trigger .pui-avatar");
  await act(async () => void avatar.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })));
  await wait(350);
  assert.equal(document.querySelectorAll(".pui-tip").length, 0);
  await press($(".pui-pcard-trigger"));
  await wait(60);
  const write = [...card()!.querySelectorAll("button")].find((b) => text(b) === "Написать")!;
  await press(write);
  await wait(200);
  assert.equal(wrote, 1);
  assert.equal(card(), null);
});

test("PersonCard: пока сотрудника нет, заготовка и кнопки, `null` не найден без кнопок, пустые поля не рисуются", async () => {
  let wrote = 0;
  await render(
    <PersonCard person={undefined} actions={<Button onClick={() => void (wrote += 1)}>Написать</Button>}>
      <span>Анна</span>
    </PersonCard>
  );
  await press($(".pui-pcard-trigger"));
  await wait(60);
  assert.equal($('.pui-pcard [role="img"]').getAttribute("aria-label"), "Загрузка");
  assert.equal(all(".pui-pcard .pui-skeleton-line").length, 1);
  // Кнопки видны и до загрузки, как в карточке веба (UserPopper рисует «Профиль» сразу), и так же закрывают карточку
  assert.equal(all(".pui-pcard button").length, 1);
  await press($(".pui-pcard button"));
  await wait(200);
  assert.equal(wrote, 1);
  assert.equal(card(), null);
  await render(
    <PersonCard person={null} actions={<Button>Написать</Button>}>
      <span>Анна</span>
    </PersonCard>
  );
  await press($(".pui-pcard-trigger"));
  await wait(60);
  assert.equal(text($(".pui-pcard-missing")), "Сотрудник не найден");
  assert.equal(all(".pui-pcard button").length, 0);
  await render(
    <PersonCard person={{ name: "Борис" }}>
      <span>Анна</span>
    </PersonCard>
  );
  await wait(20);
  const popup = card()!;
  assert.equal(text($(".pui-pcard-name", popup)), "Борис");
  assert.equal(all(".pui-pcard-muted, .pui-pcard-title, .pui-pcard-away, .pui-pcard-contacts, .pui-pcard-tags, .pui-pcard-actions", popup).length, 0);
  assert.equal($(".pui-avatar-60", popup).hasAttribute("data-presence"), false);
  assert.equal(popup.querySelector(".pui-status, .pui-hidden"), null);
});

test("PersonCard: своя кнопка становится триггером сама, без обёртки", async () => {
  await render(
    <PersonCard person={anna}>
      <button type="button" className="own">
        Анна
      </button>
    </PersonCard>
  );
  const trigger = $("button.own");
  assert(trigger.classList.contains("pui-pcard-trigger"));
  assert.equal(trigger.getAttribute("aria-haspopup"), "dialog");
  await press(trigger);
  await wait(60);
  assert(card());
});

test("PersonCard: теги в одну строку, лишние в «+N» с кружками и названиями, как UserGroupTags веба", async () => {
  const tags = [
    { name: "Финансы", color: "#54D169" },
    "Москва",
    { name: "Бухгалтерия", color: "#8739E5" },
    { name: "Наставник", color: "#FFA84F" },
    { name: "Найм", color: "#E83A30" },
  ];
  // Строка 300, каждый тег 110, счётчик 60: влезают два (110 + 8 + 110 < 300 − 60 − 8), третий виден меньше чем на треть
  const width = (el: HTMLElement) =>
    el.matches(".pui-pcard-measure > .pui-tag") ? 110 : el.matches(".pui-pcard-measure > .pui-pcard-more") ? 60 : 0;
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return width(this);
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.matches(".pui-pcard-tags") ? 300 : 0;
  });
  await render(
    <PersonCard person={{ name: "Анна", tags }}>
      <span>Анна</span>
    </PersonCard>
  );
  await press($(".pui-pcard-trigger"));
  await wait(60);
  const row = $(".pui-pcard-tags");
  const shown = all(":scope > .pui-tag", row);
  assert.deepEqual(shown.map(text), ["Финансы", "Москва", "Бухгалтерия", "Наставник", "Найм"]);
  assert.deepEqual(
    shown.map((tag) => [tag.classList.contains("pui-pcard-last"), tag.classList.contains("pui-pcard-over")]),
    [[false, false], [true, false], [false, true], [false, true], [false, true]]
  );
  const more = $(":scope > .pui-pcard-more", row);
  assert.equal(more.getAttribute("aria-hidden"), "true");
  assert.equal(text(more), "+3");
  // Кружки трёх скрытых с их названиями под указателем: на телефоне «+N» нет, теги переносятся
  const dots = all(".pui-pcard-dots > .pui-dot", more);
  assert.deepEqual(dots.map((dot) => dot.getAttribute("aria-label")), ["Бухгалтерия", "Наставник", "Найм"]);
  assert.deepEqual(dots.map((dot) => dot.style.getPropertyValue("--pui-own")), ["#8739E5", "#FFA84F", "#E83A30"]);
  // Невидимая копия для замера: все теги и счётчик со всеми, без подписей
  const measure = $(":scope > .pui-pcard-measure", row);
  assert.equal(measure.getAttribute("aria-hidden"), "true");
  assert.equal(all(".pui-tag", measure).length, 5);
  assert.equal(text($(".pui-pcard-more", measure)), "+5");
  assert.equal(all("[aria-label]", measure).length, 0);
});

test("PersonCard: сколько тегов в строке, правило веба без лишнего «+1»", () => {
  // Все влезают ровно: все, счётчик не нужен (веб и тут вычитал место счётчика)
  assert.equal(fitTags(300, [100, 100, 84], 60), 3);
  // Не влезают: место счётчика и 8 до него, теги пока влезают
  assert.equal(fitTags(300, [100, 100, 200], 60), 2);
  // Следующий тег виден на 162 − 58 + 20 + 8 = 132: при ширине 396 это ровно треть, он остаётся, при 397 уже нет
  assert.equal(fitTags(200, [50, 396, 100], 30), 2);
  assert.equal(fitTags(200, [50, 397, 100], 30), 1);
  // Первый шире места больше чем втрое: веб оставлял один «+N», здесь он виден обрезанным
  assert.equal(fitTags(200, [600, 50], 30), 1);
  assert.equal(fitTags(200, [], 30), 0);
});

test("PersonCard: срок статуса словами веба", () => {
  const now = new Date(2026, 11, 10, 12, 0);
  assert.equal(statusUntilText("2026-12-11T00:00", now), "Сегодня");
  assert.equal(statusUntilText("2026-12-10T18:00", now), "до 18:00");
  assert.equal(statusUntilText("2026-12-12T18:00", now), "до 12.12 18:00");
  assert.equal(statusUntilText(new Date(2026, 11, 11, 9, 30).toISOString(), now), "до 11.12 09:30");
  assert.equal(statusUntilText("2026-12-09T18:00", now), undefined);
  assert.equal(statusUntilText("завтра", now), undefined);
  assert(warnings.some((w) => String(w).includes("«завтра»")));
  // Строкой рядом с именем, как getUserStatusTitle веба: сегодня время, позже только день, в полночь тоже день
  assert.equal(statusLineText("Обед", "2026-12-10T18:00", now), "Обед до 18:00");
  assert.equal(statusLineText("Отпуск", "2026-12-12T18:00", now), "Отпуск до 12.12");
  assert.equal(statusLineText("Обед", "2026-12-11T00:00", now), "Обед до 11.12");
  assert.equal(statusLineText("Обед", "2026-12-09T18:00", now), "Обед");
  assert.equal(statusLineText("Обед", undefined, now), "Обед");
  assert.equal(statusLineText(" ", "2026-12-10T18:00", now), undefined);
});

test("PersonCard: когда был в сети, словами веба", () => {
  const now = new Date(2026, 11, 2, 18, 0); // среда, 2 декабря 18:00
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).toISOString();
  assert.equal(lastSeenText(at(2, 17, 59), now), "Был(а) в сети 1 мин назад");
  assert.equal(lastSeenText(at(2, 18, 0), now), "Был(а) в сети только что");
  assert.equal(lastSeenText(at(2, 17, 55), now), "Был(а) в сети 5 мин назад");
  assert.equal(lastSeenText(at(2, 15, 0), now), "Был(а) в сети 3 ч назад");
  assert.equal(lastSeenText(at(2, 9, 30), now), "Был(а) в сети в 09:30");
  assert.equal(lastSeenText(at(1, 14, 30), now), "Был(а) в сети вчера, в 14:30");
  assert.equal(lastSeenText(new Date(2026, 10, 29, 14, 30).toISOString(), now), "Был(а) в сети Вс, 14:30");
  assert.equal(lastSeenText("2026-11-30T14:30", now), "Был(а) в сети Пн, 14:30");
  assert.equal(lastSeenText("2026-11-25T14:30", now), "Был(а) в сети 25.11.2026");
  assert.equal(lastSeenText("2026-12-03T10:00", now), "Был(а) в сети только что");
  assert.equal(lastSeenText("вчера", now), undefined);
});

test("PersonCard: lastSeen без времени или в чужом формате не показан, автору предупреждение", () => {
  const now = new Date(2026, 11, 2, 18, 0);
  assert.equal(lastSeenText("2026-12-02", now), undefined);
  assert(warnings.some((w) => String(w).includes("«2026-12-02»")));
  assert.equal(lastSeenText("12/02/2026", now), undefined);
  assert(warnings.some((w) => String(w).includes("«12/02/2026»")));
});

test("PersonCard: в карточке видно, когда был в сети, если не в сети", async () => {
  await render(
    <PersonCard person={{ name: "Вера", presence: "offline", lastSeen: new Date(Date.now() - 5 * 60_000).toISOString() }}>
      <span>Вера</span>
    </PersonCard>
  );
  await press($(".pui-pcard-trigger"));
  await wait(60);
  assert.equal(text($(".pui-pcard p.pui-pcard-muted")), "Был(а) в сети 5 мин назад");
});
