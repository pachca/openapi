import type { JsonSchema } from "./server.js";

// Проверка значения по описанию `v` (подмножество JSON Schema, contract/dialect.json) теми же правилами и словами, что у
// платформы: `check` проверяет ими аргументы расписаний из кода, остальные значения проверяет платформа при вызове. Инструменты модели
// (`tools.ts`) проверяют ими аргументы от модели, в описаниях методов Пачки есть ещё `enum` и словари.

type AnySchema = { readonly [key: string]: any };

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const kindOf = (value: unknown) => (value === null ? "null" : Array.isArray(value) ? "array" : typeof value);

const typeName = (s: AnySchema): string => (s["x-file"] === true ? "uuid файла" : s["x-table"] ? `id таблицы ${s["x-table"]}` : String(s.type));

function fits(s: AnySchema, value: unknown): boolean {
  switch (s.type) {
    case "string":
      return typeof value === "string" && (s["x-file"] !== true || FILE_ID.test(value));
    case "number":
      return Number.isFinite(value);
    case "integer":
      return Number.isSafeInteger(value) && (value as number) >= (s.minimum ?? -Infinity);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return false;
  }
}

/** Ошибки вида «путь: что не так», пусто, если значение подходит под описание. */
export function valueProblems(schema: JsonSchema, value: unknown, path = ""): string[] {
  const s: AnySchema = schema;
  const refusal = (expected: string) => [`${path || "значение"}: ожидается ${expected}, получено ${kindOf(value)}`];
  if (s.anyOf) {
    const options = s.anyOf as readonly JsonSchema[];
    return options.some((o) => valueProblems(o, value, path).length === 0) ? [] : refusal(options.map(typeName).join(" или "));
  }
  if (s.type === "array") {
    return Array.isArray(value) ? value.flatMap((item, i) => valueProblems(s.items, item, `${path}[${i}]`)) : refusal("array");
  }
  if (s.type !== "object") {
    if (!fits(s, value)) return refusal(typeName(s));
    return !s.enum || s.enum.includes(value) ? [] : [`${path || "значение"}: возможные значения ${s.enum.join(", ")}`];
  }
  if (kindOf(value) !== "object") return refusal("object");
  const fields = value as Readonly<Record<string, unknown>>;
  const at = (key: string) => (path ? `${path}.${key}` : key);
  const other = (k: string) => (typeof s.additionalProperties === "object" ? valueProblems(s.additionalProperties, fields[k], at(k)) : s.additionalProperties === true ? [] : [`${at(k)}: лишнее поле`]);
  return [
    ...(s.required as readonly string[]).filter((k) => !Object.hasOwn(fields, k)).map((k) => `${at(k)}: обязательное поле`),
    ...Object.keys(fields).sort().flatMap((k) => (Object.hasOwn(s.properties, k) ? valueProblems(s.properties[k], fields[k], at(k)) : other(k))),
  ];
}
