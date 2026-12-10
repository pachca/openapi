// Раскраска кода до и после загрузки: в этом файле она не грузится заранее, как в остальных
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CodeBlock } from "../src/ui/CodeBlock.tsx";
import { loadHighlighter, loadedHighlighter } from "../src/ui/internal/highlight.ts";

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
  assert.deepEqual(errors, []);
  place.remove();
  vi.restoreAllMocks();
});

const $ = (selector: string) => {
  const found = place.querySelector<HTMLElement>(selector);
  assert(found, `нет ${selector}`);
  return found;
};

test("CodeBlock: код сразу текстом, подпись названного языка сразу, угаданного после загрузки раскраски, одна загрузка на все блоки", async () => {
  assert.equal(loadedHighlighter(), undefined);
  await act(async () =>
    root.render(
      <>
        <CodeBlock id="named" code="const a = 1" language="ts" />
        <CodeBlock id="guessed" code={'{"a":1}'} />
      </>
    )
  );
  // До загрузки: тот же текст тем же шрифтом, у названного языка подпись есть, у угадываемого пусто
  assert.equal($("#named .pui-md-lang").textContent, "TypeScript");
  assert.equal($("#guessed .pui-md-lang").textContent, "");
  assert.equal(place.querySelectorAll("[class^=hljs]").length, 0);
  assert.equal($("#guessed pre code").textContent, '{"a":1}');
  await act(async () => void (await loadHighlighter()));
  assert.equal($("#named .pui-md-lang").textContent, "TypeScript");
  assert.equal($("#named .hljs-keyword").textContent, "const");
  assert.equal($("#guessed .pui-md-lang").textContent, "JSON");
  assert.equal($("#guessed .hljs-attr").textContent, '"a"');
  assert.equal(loadHighlighter(), loadHighlighter());
  // Блок, появившийся после загрузки, раскрашен с первого кадра
  await act(async () => root.render(<CodeBlock id="late" code="SELECT 1 FROM t" />));
  assert.equal($("#late .pui-md-lang").textContent, "SQL");
});
