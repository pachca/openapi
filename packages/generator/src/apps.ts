
import { ToolSchemas, toolsModule, type SpecSchema, type ToolRow } from "./app-tools.js";

type Schema = SpecSchema & {
  $ref?: string;
  type?: string;
  format?: string;
  enum?: unknown[];
  nullable?: boolean;
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  allOf?: Schema[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  "x-query-array"?: string;
};
type Param = { name: string; in: string; required?: boolean; description?: string; schema: Schema };
type Operation = {
  operationId: string;
  description?: string;
  tags?: string[];
  parameters?: Param[];
  requestBody?: { required?: boolean; content?: Record<string, { schema: Schema }> };
  responses?: Record<string, { content?: Record<string, { schema: Schema }> }>;
  "x-requirements"?: { scope?: string | null; roles?: string[] };
};
type ScopeSchema = Schema & { "x-app-scopes"?: string[]; "x-scope-roles"?: Record<string, string[]> };
export type AppsSpec = {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, ScopeSchema> };
};

const SPEC = "packages/spec/openapi.yaml";
/** Роли пользователя в Пачке. Метод, доступный не всем, проверяется по `ctx.actor.role` до запроса. */
const USER_ROLES = ["owner", "admin", "user", "multi_guest", "guest"];

const toCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function appScopes(spec: AppsSpec): Record<string, boolean> {
  const s = spec.components.schemas.OAuthScope;
  if (!s?.enum) throw new Error(`${SPEC}: нет списка скоупов OAuthScope`);
  const app = new Set(s["x-app-scopes"] ?? []);
  if (!app.size) throw new Error(`${SPEC}: у OAuthScope нет x-app-scopes`);
  const unknown = [...app].filter((v) => !s.enum!.includes(v));
  if (unknown.length) throw new Error(`${SPEC}: x-app-scopes без такого скоупа в OAuthScope: ${unknown.join(", ")}`);
  return Object.fromEntries(s.enum.map((v) => [String(v), app.has(String(v))]));
}

/** Имена полей и параметров API в snake_case. */
function fieldNames(spec: AppsSpec): Set<string> {
  const names = new Set<string>();
  const walk = (s: Schema | undefined): void => {
    if (!s) return;
    for (const [k, v] of Object.entries(s.properties ?? {})) {
      names.add(k);
      walk(v);
    }
    for (const part of [...(s.allOf ?? []), ...(s.oneOf ?? []), ...(s.anyOf ?? []), ...(s.items ? [s.items] : [])]) walk(part);
  };
  for (const s of Object.values(spec.components.schemas)) walk(s);
  for (const op of Object.values(spec.paths).flatMap((ops) => Object.values(ops))) {
    for (const p of op.parameters ?? []) names.add(p.name);
    for (const c of Object.values(op.requestBody?.content ?? {})) walk(c.schema);
  }
  return names;
}

const ident = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
const typeName = (ref: string) => ref.split("/").pop()!.replace(/[^\w$]/g, "_");
const doc = (text: string | undefined, indent: string) => {
  if (!text?.trim()) return "";
  const lines = text.trim().replace(/\*\//g, "*\\/").split("\n");
  return lines.length === 1 ? `${indent}/** ${lines[0]} */\n` : `${indent}/**\n${lines.map((l) => `${indent} *${l ? ` ${l}` : ""}`).join("\n")}\n${indent} */\n`;
};

class Gen {
  outgoing = new Set<string>();
  private spec: AppsSpec;
  constructor(spec: AppsSpec) {
    this.spec = spec;
  }

  resolve(s: Schema): Schema {
    let seen = 0;
    while (s.$ref && seen++ < 20) s = this.spec.components.schemas[typeName(s.$ref)] ?? {};
    return s;
  }

  type(s: Schema | undefined, indent = "", out = false): string {
    if (!s) return "unknown";
    const nul = s.nullable ? " | null" : "";
    if (s.$ref) {
      if (out) this.collect(s, new Set());
      return typeName(s.$ref) + nul;
    }
    if (s.allOf) return s.allOf.map((x) => this.type(x, indent, out)).join(" & ") + nul;
    const union = s.oneOf ?? s.anyOf;
    if (union) return `(${union.map((x) => this.type(x, indent, out)).join(" | ")})${nul}`;
    if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" | ") + nul;
    if (s.type === "string" && s.format === "binary") return "PachcaFileInput" + nul;
    switch (s.type) {
      case "string": return "string" + nul;
      case "integer": case "number": return "number" + nul;
      case "boolean": return "boolean" + nul;
      case "array": return `Array<${this.type(s.items, indent, out)}>` + nul;
    }
    if (s.properties || s.additionalProperties || s.type === "object") {
      const parts: string[] = [];
      if (s.properties) {
        const inner = indent + "  ";
        const req = new Set(s.required ?? []);
        const fields = Object.entries(s.properties).map(([k, v]) => {
          if (out) this.outgoing.add(k);
          return `${doc(v.description, inner)}${inner}${ident(toCamel(k))}${req.has(k) ? "" : "?"}: ${this.type(v, inner, out)};`;
        });
        parts.push(`{\n${fields.join("\n")}\n${indent}}`);
      }
      if (s.additionalProperties) {
        parts.push(`Record<string, ${s.additionalProperties === true ? "unknown" : this.type(s.additionalProperties, indent, out)}>`);
      }
      return (parts.length ? parts.join(" & ") : "Record<string, unknown>") + nul;
    }
    return "unknown";
  }

  collect(s: Schema | undefined, seen: Set<string>): void {
    if (!s) return;
    if (s.$ref) {
      if (seen.has(s.$ref)) return;
      seen.add(s.$ref);
      return this.collect(this.resolve(s), seen);
    }
    for (const x of [...(s.allOf ?? []), ...(s.oneOf ?? []), ...(s.anyOf ?? [])]) this.collect(x, seen);
    if (s.items) this.collect(s.items, seen);
    for (const [k, v] of Object.entries(s.properties ?? {})) {
      this.outgoing.add(k);
      this.collect(v, seen);
    }
    if (typeof s.additionalProperties === "object") this.collect(s.additionalProperties, seen);
  }

  records(s: Schema | undefined, path: string, out: Set<string>, seen: string[] = []): void {
    if (!s) return;
    if (s.$ref) {
      if (seen.includes(s.$ref)) return;
      return this.records(this.resolve(s), path, out, [...seen, s.$ref]);
    }
    for (const x of [...(s.allOf ?? []), ...(s.oneOf ?? []), ...(s.anyOf ?? [])]) this.records(x, path, out, seen);
    if (s.items) this.records(s.items, path, out, seen);
    const child = (k: string) => (path ? `${path}.${k}` : k);
    for (const [k, v] of Object.entries(s.properties ?? {})) this.records(v, child(k), out, seen);
    if (typeof s.additionalProperties === "object") {
      out.add(path);
      this.records(s.additionalProperties, child("*"), out, seen);
    }
  }
}

const SECTION = (tag: string) =>
  tag.split(/\s+/).map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join("");
const METHOD = (operationId: string) => {
  const parts = operationId.split("_");
  return parts.length > 1 ? parts.slice(1).join("_") : parts[0]!;
};
const json = (c: Record<string, unknown> | undefined) => !c || Object.keys(c).every((k) => k === "application/json");
const binary = (c: Record<string, { schema: Schema }> | undefined) =>
  !!c && Object.keys(c).length > 0 && Object.entries(c).every(([k, v]) => k !== "application/json" && v.schema?.type === "string" && v.schema.format === "binary");

/** Строка таблицы методов `ctx.pachca`: по ней клиент в сборке приложения собирает запрос и проверяет права до него. */
export interface PachcaOpRow {
  method: string;
  path: string;
  scope: string;
  binary?: boolean;
  botOnly?: boolean;
  bodyRecords?: string[];
  resultRecords?: string[];
  queryArrays?: string[];
  multipart?: string[];
}

export interface AppsOutput {
  /** Типы методов (`PachcaApi`) и моделей. */
  source: string;
  /** Таблица методов `раздел.метод` → строка. */
  ops: Record<string, PachcaOpRow>;
  /** Все скоупы API: выдаётся ли скоуп приложениям. */
  scopes: Record<string, boolean>;
  /** Модуль с описаниями методов для модели. Методов с файлами в нём нет. */
  tools: string;
  /** Сколько методов в `tools`. */
  toolCount: number;
  /** Чьи описания для модели сокращены: слишком длинные. */
  shortened: string[];
}

/**
 * Клиент API Пачки для приложений: типы и компактная таблица методов вместо кода на каждый метод. Только скоупы из
 * `x-app-scopes`, ответ как в API (без развёртки `data`), без перебора страниц и повторов: это делает код приложения.
 */
export function generateApps(spec: AppsSpec): AppsOutput {
  const g = new Gen(spec);
  const forApps = appScopes(spec);
  const scopeRoles = spec.components.schemas.OAuthScope?.["x-scope-roles"] ?? {};
  const sections = new Map<string, string[]>();
  const table: Record<string, PachcaOpRow> = {};
  const toolSchemas = new ToolSchemas(spec.components.schemas, fieldNames(spec));
  const toolRows: ToolRow[] = [];
  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const [verb, op] of Object.entries(ops)) {
      if (!["get", "post", "put", "patch", "delete"].includes(verb)) continue;
      const scope = op["x-requirements"]?.scope;
      if (!scope || !forApps[scope]) continue;
      const okCode = Object.keys(op.responses ?? {}).find((c) => /^2\d\d$/.test(c));
      const okContent = okCode ? op.responses![okCode]!.content : undefined;
      const binaryResult = binary(okContent);
      const form = op.requestBody?.content?.["multipart/form-data"]?.schema;
      if ((!json(op.requestBody?.content) && !form) || (!json(okContent) && !binaryResult)) continue;
      if (op.tags?.[0] === "Files" && !binaryResult) continue;

      const section = SECTION(op.tags?.[0] ?? "Common");
      const method = METHOD(op.operationId);
      const params = op.parameters ?? [];
      const group = (where: string) => {
        const ps = params.filter((p) => p.in === where);
        if (!ps.length) return undefined;
        for (const p of ps) if (where === "query") g.outgoing.add(p.name);
        const fields = ps.map((p) => `${doc(p.description, "      ")}      ${ident(toCamel(p.name))}${p.required ? "" : "?"}: ${g.type(p.schema, "      ")};`);
        return { required: ps.some((p) => p.required), text: `{\n${fields.join("\n")}\n    }` };
      };
      const args: string[] = [];
      const pathArgs = group("path");
      if (pathArgs) args.push(`    path: ${pathArgs.text};`);
      const queryArgs = group("query");
      if (queryArgs) args.push(`    query${queryArgs.required ? "" : "?"}: ${queryArgs.text};`);
      const body = op.requestBody?.content?.["application/json"]?.schema ?? form;
      if (body) args.push(`    body${op.requestBody?.required ? "" : "?"}: ${g.type(body, "    ", true)};`);
      const multipart = form ? Object.entries(g.resolve(form).properties ?? {}).filter(([, v]) => v.type === "string" && v.format === "binary").map(([k]) => k) : [];

      const resSchema = okContent?.["application/json"]?.schema;
      const result = binaryResult ? "PachcaDownload" : resSchema ? g.type(resSchema, "    ") : "void";
      const bodyRecords = new Set<string>();
      g.records(body, "", bodyRecords);
      const resultRecords = new Set<string>();
      g.records(resSchema, "", resultRecords);
      const queryArrays = params.filter((p) => p.in === "query" && p.schema["x-query-array"] === "brackets").map((p) => p.name);
      const allowed = op["x-requirements"]?.roles ?? scopeRoles[scope.replace(/:/g, "_")] ?? [...USER_ROLES, "bot"];
      const roles = USER_ROLES.filter((r) => allowed.includes(r));
      const botOnly = roles.length === 0;

      const note = `${op.description?.trim() ?? op.operationId}\n\nСкоуп \`${scope}\`${botOnly ? ", только бот" : `, роли ${roles.join(", ")}`}. ${verb.toUpperCase()} ${path}`;
      const argsType = args.length ? `{\n${args.join("\n")}\n  }` : "{}";
      (sections.get(section) ?? sections.set(section, []).get(section)!).push(
        `${doc(note, "    ")}    ${method}: PachcaOp<${JSON.stringify(scope)}, ${botOnly}, ${argsType.replace(/\n/g, "\n  ")}, ${result.replace(/\n/g, "\n  ")}>;`
      );
      const row: PachcaOpRow = { method: verb.toUpperCase(), path, scope };
      if (binaryResult) row.binary = true;
      // Роли в таблицу не попадают: их проверяет Пачка по токену, в типах они только в описании метода
      if (botOnly) row.botOnly = true;
      if (bodyRecords.size) row.bodyRecords = [...bodyRecords];
      if (resultRecords.size) row.resultRecords = [...resultRecords];
      if (queryArrays.length) row.queryArrays = queryArrays;
      if (multipart.length) row.multipart = multipart;
      table[`${section}.${method}`] = row;

      if (binaryResult || form) continue; // файлы модель не передаёт и не читает
      const part = (name: "path" | "query") => {
        const list = params.filter((p) => p.in === name);
        const properties = Object.fromEntries(list.map((p) => [p.name, { ...p.schema, description: p.description ?? p.schema.description }]));
        const required = list.filter((p) => p.required).map((p) => p.name);
        return list.length ? [{ name, required: required.length > 0, schema: { type: "object", properties, required } }] : [];
      };
      const groups = [...part("path"), ...part("query"), ...(body ? [{ name: "body", required: !!op.requestBody?.required, schema: body }] : [])];
      toolRows.push(toolSchemas.row(`${section}.${method}`, op.description ?? op.operationId, verb !== "get", groups, resSchema));
    }
  }

  const broken = [...g.outgoing].filter((k) => toSnake(toCamel(k)) !== k);
  if (broken.length) throw new Error(`${SPEC}: имена полей не переводятся в camelCase и обратно: ${broken.join(", ")}`);

  const models = Object.entries(spec.components.schemas).map(([name, s]) => `${doc(s.description, "")}export type ${typeName(name)} = ${g.type(s)};`);
  const api = [...sections].map(([name, methods]) => `  ${name}: {\n${methods.join("\n")}\n  };`);
  const source = `// Сгенерировано из ${SPEC} (@pachca/generator --lang apps, bun run generate в packages/app-sdk). Не править.
import type { PachcaDownload, PachcaFileInput, PachcaOp } from "../pachca.js";

${models.join("\n\n")}

/** Методы API Пачки: \`ctx.pachca.bot\` и \`ctx.pachca.user\` с правами из объявлений функции. */
export interface PachcaApi {
${api.join("\n")}
}
`;
  const ops = Object.fromEntries(Object.entries(table).sort(([a], [b]) => a.localeCompare(b)));
  toolRows.sort((a, b) => a.method.localeCompare(b.method));
  return { source, ops, scopes: forApps, tools: toolsModule(toolRows, SPEC), toolCount: toolRows.length, shortened: toolSchemas.shortened };
}
