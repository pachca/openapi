// Описания методов `ctx.pachca` для модели: из них приложение собирает инструменты (`@pachca/app-sdk/tools`). Имена полей те же, что
// у аргументов метода в TypeScript, поэтому ответ модели передают в метод как есть.

/** Схема из спецификации API в той части, которую читает генератор инструментов. */
export interface SpecSchema {
  $ref?: string;
  type?: string;
  format?: string;
  enum?: unknown[];
  nullable?: boolean;
  description?: string;
  properties?: Record<string, SpecSchema>;
  required?: string[];
  additionalProperties?: boolean | SpecSchema;
  items?: SpecSchema;
  allOf?: SpecSchema[];
  oneOf?: SpecSchema[];
  anyOf?: SpecSchema[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  "x-enum-descriptions"?: Record<string, string>;
}

type Json = { [key: string]: unknown };

/** Описание метода для модели, схема его аргументов `{ path, query, body }` и ответа. */
export interface ToolRow {
  /** Метод `раздел.метод`. */
  method: string;
  description: string;
  /** Метод что-то меняет: после обрыва связи модель не должна повторять вызов. */
  changes: boolean;
  schema: Json;
  returns: Json;
}

const TEXT_MAX = 1200; // описание метода
const FIELD_MAX = 400; // описание поля
const LIMITS = ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"] as const;
const FORMATS = new Set(["date-time", "date"]);

/** Имя в snake_case в тексте описания. Значение после `=` и часть упоминания `<@user_id>` именем поля не считаются. */
const SNAKE = /(?<![\w@=])[a-z0-9]+(?:_[a-z0-9]+)+(?!\w)/g;

const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** Начало текста до предела: целыми абзацами, а первый абзац целыми предложениями. */
function fit(text: string, max: number): string {
  if (text.length <= max) return text;
  const whole = (parts: string[], glue: string) => {
    let out = "";
    for (const part of parts) {
      const next = out ? out + glue + part : part;
      if (next.length > max) break;
      out = next;
    }
    return out;
  };
  return whole(text.split("\n\n"), "\n\n") || whole(text.split(/(?<=[.!?])\s+/), " ") || text.slice(0, max);
}

/** Имена аргументов и там, где описание пишет их без кавычек: «если file_type указан как image». */
function ownNames(row: ToolRow): ToolRow {
  const own = new Set<string>();
  JSON.stringify(row.schema, (key, value) => {
    if (key === "properties") for (const name of Object.keys(value)) own.add(name);
    return value;
  });
  const rename = (text: string) => text.replace(SNAKE, (name) => (own.has(camel(name)) ? camel(name) : name));
  return JSON.parse(JSON.stringify(row), (key, value) => (key === "description" && typeof value === "string" ? rename(value) : value));
}

export class ToolSchemas {
  /** Методы и поля, описание которых не поместилось целиком. */
  readonly shortened: string[] = [];
  private schemas: Record<string, SpecSchema>;
  private names: Set<string>;

  /** `names`: имена полей API в snake_case, в описаниях их заменяют имена из аргументов. */
  constructor(schemas: Record<string, SpecSchema>, names: Set<string>) {
    this.schemas = schemas;
    this.names = names;
  }

  /** Текст без ссылок на документацию: модель по ним не пойдёт. */
  text(source: string | undefined, max: number, where: string): string {
    const clean = (source ?? "")
      .replace(/\[([^\]]+)\]\([^)]*(?:\([^)]*\)[^)]*)*\)/g, "$1")
      .replace(/`[^`\n]+`/g, (code) => code.replace(SNAKE, (name) => (this.names.has(name) ? camel(name) : name)))
      .trim();
    const short = fit(clean, max);
    if (short !== clean) this.shortened.push(where);
    return short;
  }

  /** JSON Schema без ссылок: `$ref` раскрыты, `nullable` это вариант `null`. */
  schema(s: SpecSchema, where: string, open: readonly string[] = []): Json {
    if (s.$ref) {
      const name = s.$ref.split("/").pop()!;
      if (open.includes(name)) throw new Error(`${where}: схема ${name} ссылается сама на себя, инструмента из метода не будет`);
      const { $ref: _, ...own } = s;
      return this.schema({ ...this.schemas[name], ...own }, where, [...open, name]);
    }
    const values = s["x-enum-descriptions"];
    const meanings = values ? Object.entries(values).map(([value, text]) => `${value}: ${text}`).join("; ") : "";
    const description = this.text([s.description?.trim().replace(/\.$/, ""), meanings].filter(Boolean).join(". "), FIELD_MAX, where);
    const about = description ? { description } : {};
    if (s.nullable) {
      const { nullable: _, description: __, ...rest } = s;
      return { anyOf: [this.schema(rest, where, open), { type: "null" }], ...about };
    }
    if (s.allOf) {
      const parts = s.allOf.map((part) => this.schema(part, where, open));
      if (parts.length === 1) return { ...parts[0], ...about };
      const all = (key: string) => parts.map((part) => part[key]);
      return {
        type: "object",
        properties: Object.assign({}, ...all("properties")),
        required: [...new Set(all("required").flat())],
        additionalProperties: false,
        ...about,
      };
    }
    const union = s.oneOf ?? s.anyOf;
    if (union) return { anyOf: union.map((part) => this.schema(part, where, open)), ...about };
    if (s.type === "array") return { type: "array", items: this.schema(s.items ?? {}, `${where}[]`, open), ...this.limits(s), ...about };
    if (s.type === "object" || s.properties || s.additionalProperties) {
      const extra = s.additionalProperties;
      return {
        type: "object",
        properties: Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [camel(k), this.schema(v, `${where}.${camel(k)}`, open)])),
        required: (s.required ?? []).map(camel),
        additionalProperties: this.extra(s, where, open),
        ...about,
      };
    }
    if (!s.type) throw new Error(`${where}: у схемы нет типа, инструмента из метода не будет`);
    return { type: s.type, ...(s.enum && { enum: s.enum }), ...(FORMATS.has(s.format ?? "") && { format: s.format }), ...this.limits(s), ...about };
  }

  /** Поля, которых нет в `properties`: у словаря любые, у остальных объектов их быть не может. */
  private extra(s: SpecSchema, where: string, open: readonly string[]): boolean | Json {
    const extra = s.additionalProperties;
    if (typeof extra !== "object") return extra ?? !s.properties;
    return Object.keys(extra).length ? this.schema(extra, `${where}.*`, open) : true;
  }

  private limits(s: SpecSchema): Json {
    return Object.fromEntries(LIMITS.flatMap((k) => (s[k] === undefined ? [] : [[k, s[k]]])));
  }

  /** Строка инструмента. `groups`: части аргументов (`path`, `query`, `body`) и обязательна ли каждая. Без `result` ответ пустой. */
  row(method: string, about: string | undefined, changes: boolean, groups: { name: string; required: boolean; schema: SpecSchema }[], result?: SpecSchema): ToolRow {
    const row: ToolRow = {
      method,
      description: this.text(about, TEXT_MAX, method),
      changes,
      schema: {
        type: "object",
        properties: Object.fromEntries(groups.map((g) => [g.name, this.schema(g.schema, `${method} ${g.name}`)])),
        required: groups.filter((g) => g.required).map((g) => g.name),
        additionalProperties: false,
      },
      returns: result ? this.schema(result, `${method} ответ`) : { type: "null" },
    };
    return ownNames(row);
  }
}

/** Модуль с инструментами: отдельная константа на метод, чтобы в сборку приложения попадали только нужные. */
export function toolsModule(rows: ToolRow[], spec: string): string {
  const names = rows.map((row) => row.method.split(".")[1]!);
  const bad = names.filter((name, i) => names.indexOf(name) !== i || !/^[a-z][A-Za-z0-9]*$/.test(name));
  if (bad.length) throw new Error(`${spec}: имена методов не годятся для экспортов инструментов: ${bad.join(", ")}`);
  const constants = rows.map(({ method, ...row }, i) => {
    const [section] = method.split(".");
    const title = row.description.split("\n")[0]!.replaceAll("*/", "* /");
    return `/** ${title}: \`ctx.pachca.<сторона>.${method}\`. */\nexport const ${names[i]}: SourceOf<PachcaApi["${section}"]["${names[i]}"]> = ${JSON.stringify({ method, ...row })};`;
  });
  return `// Сгенерировано из ${spec} (@pachca/generator --lang apps, bun run generate в packages/app-sdk). Не править.
import type { PachcaOp } from "../pachca.js";
import type { ToolSource } from "../tools.js";
import type { PachcaApi } from "./pachca.js";

type SourceOf<M> = M extends PachcaOp<string, boolean, infer Args, infer Result> ? ToolSource<Args, Result> : never;

${constants.join("\n\n")}
`;
}
