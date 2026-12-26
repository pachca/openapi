// Проверка значения по схеме диалекта `v` (contract/dialect.json): тем же правилам следует платформа перед запуском.

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const kindOf = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

/** Почему значение не подходит под схему: `text: ожидается string, получено number`. Пустая строка, если подходит. */
export function valueProblem(value: unknown, schema: unknown, path = ""): string {
  if (!isObject(schema)) return "";
  const at = path ? `${path}: ` : "";
  const child = (key: string) => (path ? `${path}.${key}` : key);
  if (Array.isArray(schema.anyOf)) {
    const problems = schema.anyOf.map((option) => valueProblem(value, option, path));
    return problems.includes("") ? "" : (problems[0] ?? "");
  }
  const got = kindOf(value);
  const wrong = (wanted: unknown) => `${at}ожидается ${String(wanted)}, получено ${got}`;
  if (schema.type === undefined) return "";
  if (schema.type === "integer") {
    const min = typeof schema.minimum === "number" ? schema.minimum : -Number.MAX_SAFE_INTEGER;
    if (got !== "number") return wrong("number");
    return Number.isSafeInteger(value) && (value as number) >= min ? "" : `${at}ожидается целое число от ${min}`;
  }
  if (got !== schema.type) return wrong(schema.type);
  if (typeof value === "string") return schema.format === "uuid" && !UUID.test(value) ? `${at}ожидается id файла` : "";
  if (Array.isArray(value)) return firstProblem(value.map((item, i) => () => valueProblem(item, schema.items, `${path}[${i}]`)));
  if (!isObject(value)) return "";
  const properties = isObject(schema.properties) ? schema.properties : {};
  const extra = schema.additionalProperties === false && Object.keys(value).find((key) => !Object.hasOwn(properties, key));
  if (extra) return `${child(extra)}: лишнее поле`;
  const missing = list(schema.required).find((key) => !Object.hasOwn(value, String(key)));
  if (missing !== undefined) return `${child(String(missing))}: нет обязательного поля`;
  return firstProblem(Object.entries(value).map(([key, item]) => () => valueProblem(item, properties[key], child(key))));
}

function firstProblem(checks: readonly (() => string)[]): string {
  for (const check of checks) {
    const problem = check();
    if (problem) return problem;
  }
  return "";
}
