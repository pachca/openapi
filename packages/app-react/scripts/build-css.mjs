// dist/ui.css: стили компонентов из src/ui/css по порядку имён файлов, без комментариев.
// Комментарии в исходниках для тех, кто правит SDK: в пакет они не идут.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../src/ui/css/", import.meta.url);
const files = readdirSync(dir)
  .filter((name) => name.endsWith(".css"))
  .sort();

const css = files
  .map((name) => readFileSync(new URL(name, dir), "utf8"))
  .join("\n")
  // В строках стилей нет «/*», поэтому комментарий это всё от «/*» до ближайшего «*/».
  // Комментарий на своих строках уходит вместе с ними, после правила только он сам.
  .replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n/gm, "")
  .replace(/[ \t]*\/\*[\s\S]*?\*\//g, "")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

if (/\/\*|\*\//.test(css)) throw new Error("ui.css: остался незакрытый комментарий");
writeFileSync(new URL("../dist/ui.css", import.meta.url), css + "\n");
