// Раскраска кода, как SyntaxHighlighter веба (legacy/ui/SyntaxHighlighter/SyntaxHighlighter.tsx): lowlight с общими
// грамматиками highlight.js, 1С и PowerShell, те же псевдонимы и то же угадывание языка. Файл грузится отдельно через
// import() в highlight.ts: приложение без блоков кода его не собирает, с ними запускает при первом блоке
import $1c from "highlight.js/lib/languages/1c";
import powershell from "highlight.js/lib/languages/powershell";
import { common, createLowlight } from "lowlight";
import { createElement, type ReactNode } from "react";

const lowlight = createLowlight(common);

const ALIASES: Record<string, string[]> = {
  json: ["json"],
  javascript: ["javascript", "js", "jsx"],
  typescript: ["typescript", "ts", "tsx", "typescriptreact"],
  java: ["java"],
  python: ["python", "py"],
  c: ["c"],
  go: ["go", "golang"],
  php: ["php"],
  swift: ["swift"],
  ruby: ["ruby", "rb"],
  bash: ["bash", "sh"],
  sql: ["sql"],
  "1c": ["1c", "bsl", "oscript"],
  powershell: ["powershell", "ps", "ps1", "pwsh"],
  xml: ["xml", "html", "xhtml", "svg"],
};

lowlight.registerAlias(ALIASES);
lowlight.register({ "1c": $1c, powershell });

const AUTO = ["javascript", "typescript", "json", "python", "bash", "go", "java", "kotlin", "swift", "c", "cpp", "csharp", "ruby", "php", "rust", "sql", "yaml", "xml", "css", "1c"];

const MIN_RELEVANCE = 3;
const MIN_RELEVANCE_PER_100_CHARS = 2;
const MAX_SHELL_SESSION_LINES = 6;
const CYRILLIC = /[Ѐ-ӿ]/;
const SHELL_COMMAND =
  /^\s*(?:\$\s*|sudo\s+)?(?:git|docker|docker-compose|npm|npx|bun|yarn|pnpm|curl|wget|kubectl|ssh|scp|apt|apt-get|brew|make|cd|ls|cat|grep|rm|mkdir|cp|mv|chmod|systemctl|journalctl|psql|redis-cli|tar|find|sed|awk)\b/;

/** Угадать язык по коду, как detectCodeLanguage веба: сначала явные признаки, потом highlight.js по двадцати языкам. */
export function detect(code: string): string | undefined {
  const trimmed = code.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      JSON.parse(trimmed);
      return "json";
    } catch {
      // Не JSON: угадываем дальше
    }
  }
  if (/^#!.*\b(?:bash|sh|zsh|dash)\b/.test(trimmed)) return "bash";
  if (trimmed.startsWith("<?php")) return "php";
  if (trimmed.startsWith("<?xml") || /^<!doctype\s+html/i.test(trimmed)) return "xml";
  if (/^\s*(?:Процедура|Функция|&НаКлиенте|&НаСервере)\b/mu.test(trimmed) && /(?:КонецПроцедуры|КонецФункции|КонецЕсли|КонецЦикла|\sТогда)\b/u.test(trimmed)) {
    return "1c";
  }
  if (/^\s*(?:INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(?:TABLE|INDEX)|ALTER\s+TABLE|DROP\s+TABLE)\b/i.test(trimmed)) return "sql";
  if (/^\s*(?:SELECT|WITH)\b/i.test(trimmed) && /\bFROM\b/i.test(trimmed)) return "sql";
  if (/^\s*(?:def\s+\w+\(.*\)\s*(?:->.+)?:|from\s+[\w.]+\s+import\s)/m.test(trimmed)) return "python";
  if (/\b(?:module\.exports|require\(['"])/.test(trimmed)) return "javascript";
  if (/\b(?:System\.out\.print|public\s+static\s+void\s+main|Collectors\.)/.test(trimmed)) return "java";

  const shellLines = CYRILLIC.test(trimmed) ? [] : trimmed.split("\n").filter((line) => line.trim());
  const [firstShellLine] = shellLines;
  const shellCommands = shellLines.filter((line) => SHELL_COMMAND.test(line)).length;
  if (shellCommands / shellLines.length >= 0.5) return "bash";
  if (shellLines.length <= MAX_SHELL_SESSION_LINES && firstShellLine && SHELL_COMMAND.test(firstShellLine)) return "bash";

  const { language, relevance = 0 } = lowlight.highlightAuto(trimmed, { subset: AUTO }).data ?? {};
  if (!language || relevance < MIN_RELEVANCE) return undefined;
  if ((relevance / Math.max(trimmed.length, 1)) * 100 < MIN_RELEVANCE_PER_100_CHARS) return undefined;
  return language;
}

/** Имя языка из подписи блока, как resolveLowlightLanguage веба: `TS` даёт `typescript`, `html` даёт `xml`. */
export function resolve(language: string): string | undefined {
  if (!language) return undefined;
  const lower = language.toLowerCase();
  const canonical = lowlight.listLanguages().find((name) => name.toLowerCase() === lower);
  if (canonical) return canonical;
  for (const [name, aliases] of Object.entries(ALIASES)) {
    if (aliases.includes(lower)) return name;
  }
  return undefined;
}

const LABELS: Record<string, string> = {
  arduino: "Arduino",
  bash: "Bash",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  css: "CSS",
  diff: "Diff",
  go: "Go",
  graphql: "GraphQL",
  ini: "INI",
  java: "Java",
  javascript: "JavaScript",
  json: "JSON",
  kotlin: "Kotlin",
  less: "Less",
  lua: "Lua",
  makefile: "Makefile",
  markdown: "Markdown",
  objectivec: "Objective-C",
  perl: "Perl",
  php: "PHP",
  python: "Python",
  r: "R",
  ruby: "Ruby",
  rust: "Rust",
  scss: "SCSS",
  shell: "Shell",
  sql: "SQL",
  swift: "Swift",
  typescript: "TypeScript",
  vbnet: "VB.NET",
  wasm: "WebAssembly",
  xml: "XML",
  yaml: "YAML",
  powershell: "PowerShell",
  "php-template": "PHP Template",
  "python-repl": "Python REPL",
  "1c": "1C",
};

/** Подпись языка, как beautifyLowlightLanguage веба. Без языка «Текст» (в вебе Plain Text). */
export function labelOf(language: string): string {
  return language === "plaintext" ? "Текст" : (LABELS[language] ?? language);
}

/** Длиннее этого код не раскрашивается вовсе: как разметка в Markdown, раскраска не должна тормозить экран. */
export const PLAIN_AFTER = 100_000;
/** Язык угадывается по коду не длиннее этого: угадывание прогоняет код через двадцать грамматик. */
const DETECT_UP_TO = 20_000;

type Tree = ReturnType<typeof lowlight.highlight>;
type Node = Tree["children"][number];

// lowlight отдаёт только span с классами hljs-* и текст: свой короткий перевод в элементы React вместо hast-util-to-jsx-runtime
function nodes(list: readonly Node[]): ReactNode[] {
  return list.map((node, key) => {
    if (node.type === "text") return node.value;
    if (node.type !== "element") return null;
    const className = node.properties["className"];
    return createElement("span", { key, className: Array.isArray(className) ? className.join(" ") : undefined }, nodes(node.children as Node[]));
  });
}

/**
 * Раскрасить код. Язык подписи: имя, псевдоним веба или псевдоним самой грамматики (`kt`, `yml`, `zsh`). Незнакомый язык
 * не угадывается, а остаётся текстом: автор назвал его сам, и чужая раскраска с его подписью разойдётся. Без языка он
 * угадывается по коду, как в вебе. `language` в ответе это язык раскраски, `plaintext` без неё.
 */
export function highlight(code: string, language: string | undefined): { language: string; nodes: ReactNode } {
  const lower = language?.toLowerCase();
  const name = lower ? (resolve(lower) ?? (lowlight.registered(lower) ? lower : undefined)) : code.length <= DETECT_UP_TO ? detect(code) : undefined;
  if (!name || name === "plaintext" || code.length > PLAIN_AFTER) return { language: name ?? "plaintext", nodes: code };
  return { language: name, nodes: nodes(lowlight.highlight(name, code).children) };
}
