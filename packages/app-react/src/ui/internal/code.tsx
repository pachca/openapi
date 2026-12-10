// Блок кода: общий для CodeBlock и тройных кавычек в Markdown, как CodeBlockHighlighted в Markup.tsx веба
import { useSyncExternalStore, type CSSProperties, type Ref } from "react";
import { CopyButton } from "../CopyButton.js";
import { IconButton } from "../IconButton.js";
import { cx } from "./cx.js";

const LANGS: Record<string, string> = {
  js: "JavaScript",
  jsx: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  typescript: "TypeScript",
  json: "JSON",
  sh: "Bash",
  bash: "Bash",
  shell: "Bash",
  zsh: "Bash",
  sql: "SQL",
  py: "Python",
  python: "Python",
  html: "HTML",
  css: "CSS",
  yaml: "YAML",
  yml: "YAML",
  go: "Go",
  kotlin: "Kotlin",
  kt: "Kotlin",
  swift: "Swift",
  csharp: "C#",
  cs: "C#",
  java: "Java",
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

/** Шапка с языком, кнопками «Переносить строки» и «Скопировать код», под ней код. Строки по умолчанию не переносятся и прокручиваются вбок. */
export function CodeFrame({ code, language, label, className, style, id, ref }: CodeFrameProps) {
  const wrapped = useSyncExternalStore(subscribe, read, () => false);
  return (
    <div ref={ref} id={id} className={cx("pui-md-pre", className)} style={style} data-wrap={wrapped || undefined}>
      <div className="pui-md-pre-head">
        <span className="pui-md-lang">{language ? (LANGS[language.toLowerCase()] ?? language) : "Текст"}</span>
        <span className="pui-md-pre-actions">
          <IconButton icon={wrapped ? "move-horizontal" : "wrap-text"} label={wrapped ? "Не переносить строки" : "Переносить строки"} size="sm" className="pui-md-wrap" onClick={toggle} />
          <CopyButton value={code} size="sm" label="Скопировать код" />
        </span>
      </div>
      <pre tabIndex={0} aria-label={label}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
