// Блок кода: общий для CodeBlock и тройных кавычек в Markdown, как CodeBlockHighlighted в Markup.tsx веба
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type Ref } from "react";
import { CopyButton } from "../CopyButton.js";
import { IconButton } from "../IconButton.js";
import { cx } from "./cx.js";
import { loadedHighlighter, loadHighlighter } from "./highlight.js";

// Подписи языков сразу, до загрузки раскраски: имена как beautifyLowlightLanguage веба, псевдонимы как LANGUAGE_ALIASES веба
// и грамматик highlight.js. Язык, которого здесь нет, подписан как есть. Одно отличие нарочно: html, xhtml и svg веб сводит
// к грамматике xml и подписывает «XML» (SyntaxHighlighter.tsx: xml: ['xml', 'html', 'xhtml', 'svg']), здесь подпись та, что
// написал автор, а раскраска та же xml
const LANGS: Record<string, string> = {
  js: "JavaScript",
  jsx: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  typescript: "TypeScript",
  typescriptreact: "TypeScript",
  json: "JSON",
  sh: "Bash",
  bash: "Bash",
  zsh: "Bash",
  shell: "Shell",
  sql: "SQL",
  py: "Python",
  python: "Python",
  html: "HTML",
  xhtml: "XHTML",
  svg: "SVG",
  xml: "XML",
  css: "CSS",
  scss: "SCSS",
  less: "Less",
  yaml: "YAML",
  yml: "YAML",
  go: "Go",
  golang: "Go",
  kotlin: "Kotlin",
  kt: "Kotlin",
  swift: "Swift",
  csharp: "C#",
  cs: "C#",
  java: "Java",
  c: "C",
  cpp: "C++",
  rb: "Ruby",
  ruby: "Ruby",
  rs: "Rust",
  rust: "Rust",
  php: "PHP",
  lua: "Lua",
  diff: "Diff",
  graphql: "GraphQL",
  ini: "INI",
  makefile: "Makefile",
  md: "Markdown",
  markdown: "Markdown",
  objectivec: "Objective-C",
  perl: "Perl",
  r: "R",
  vbnet: "VB.NET",
  "1c": "1C",
  bsl: "1C",
  oscript: "1C",
  powershell: "PowerShell",
  ps: "PowerShell",
  ps1: "PowerShell",
  pwsh: "PowerShell",
};

// Переносить ли строки: один выбор на все блоки кода приложения, запомнен, как wrap-code в localStorage веба
const KEY = "pachca:wrap-code";
const listeners = new Set<() => void>();
let wrap: boolean | undefined;

function read(): boolean {
  if (wrap === undefined) {
    try {
      wrap = globalThis.localStorage?.getItem(KEY) === "true";
    } catch {
      wrap = false;
    }
  }
  return wrap;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function toggle() {
  wrap = !read();
  try {
    globalThis.localStorage?.setItem(KEY, String(wrap));
  } catch {
    // Без хранилища выбор живёт до перезагрузки
  }
  for (const listener of listeners) listener();
}

interface CodeFrameProps {
  code: string;
  language: string | undefined;
  label: string;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  id?: string | undefined;
  ref?: Ref<HTMLDivElement> | undefined;
}

/**
 * Шапка с языком, кнопками «Переносить строки» и «Скопировать код», под ней код. Строки по умолчанию не переносятся и прокручиваются вбок.
 * Код сразу стоит текстом тем же шрифтом, раскраска ложится поверх, когда загрузится, и ничего не сдвигает.
 */
export function CodeFrame({ code, language, label, className, style, id, ref }: CodeFrameProps) {
  const wrapped = useSyncExternalStore(subscribe, read, () => false);
  const [core, setCore] = useState(loadedHighlighter);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (core) return;
    let live = true;
    loadHighlighter().then(
      (loaded) => live && setCore(loaded),
      () => live && setFailed(true)
    );
    return () => {
      live = false;
    };
  }, [core]);
  const result = useMemo(() => core?.highlight(code, language), [core, code, language]);
  // Подпись названного языка видна сразу и не меняется. Без языка подпись пустая, пока язык не угадан: потом его имя или «Текст»
  const named = language ? (LANGS[language.toLowerCase()] ?? language) : undefined;
  const lang = named ?? (result ? core!.labelOf(result.language) : failed ? "Текст" : "");
  return (
    <div ref={ref} id={id} className={cx("pui-md-pre", className)} style={style} data-wrap={wrapped || undefined}>
      <div className="pui-md-pre-head">
        <span className="pui-md-lang">{lang}</span>
        <span className="pui-md-pre-actions">
          <IconButton icon={wrapped ? "move-horizontal" : "wrap-text"} label={wrapped ? "Не переносить строки" : "Переносить строки"} size="sm" className="pui-md-wrap" onClick={toggle} />
          <CopyButton value={code} size="sm" label="Скопировать код" copiedLabel="Сниппет кода скопирован" />
        </span>
      </div>
      <pre tabIndex={0} aria-label={label}>
        <code>{result ? result.nodes : code}</code>
      </pre>
    </div>
  );
}
