import type { AppFailure, Result } from "./result.js";
import type { FetchResponse } from "./rights.js";
// Язык `v`: описания значений для схемы, аргументов и результатов функций.

/** Фрагмент JSON Schema (подмножество). Описание это данные: проверяет их платформа, кода проверки в сборке нет. */
export type JsonSchema =
  | { readonly type: "string" | "number" | "boolean" | "integer" | "null" | "array" | "object" | "result" | "fetchResponse"; readonly [key: string]: unknown }
  | { readonly anyOf: readonly JsonSchema[]; readonly [key: string]: unknown };

/** Описание значения. `T` виден только типам, `optional` говорит, что поле можно не передавать. */
export interface Validator<T = unknown, O extends boolean = boolean> {
  readonly schema: JsonSchema;
  readonly optional: O;
  readonly _type?: T;
  /** Описание значения: попадает в схему (`description`), отчёт о приложении и внешний API. */
  describe(text: string): Validator<T, O>;
}
export type AnyValidator = Validator<any, boolean>;

/** Объект из описаний: аргументы функции и поля документа. */
export type FieldsDef = { readonly [key: string]: AnyValidator };

/** Описание объекта: `fields` его поля, чтобы собрать из них другой объект: `v.object({ ...doc(schema, "tasks").fields, ownerName: v.string() })`. */
export interface ObjectValidator<F extends FieldsDef> extends Validator<Infer<F>, false> {
  readonly fields: F;
  describe(text: string): ObjectValidator<F>;
}

/** Описание по готовой схеме. */
export const make = <T, O extends boolean>(schema: JsonSchema, optional: O): Validator<T, O> => ({
  schema,
  optional,
  describe: (text: string) => make<T, O>({ ...schema, description: text }, optional),
});

export const makeObject = <F extends FieldsDef>(fields: F, schema: JsonSchema = objectSchema(fields)): ObjectValidator<F> => ({
  schema,
  optional: false,
  fields,
  describe: (text: string) => makeObject(fields, { ...schema, description: text }),
});

/** Объект из описаний как JSON Schema: поля без `v.optional` обязательны, лишних полей быть не может. */
export const objectSchema = (fields: FieldsDef): JsonSchema => ({
  type: "object",
  properties: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.schema])),
  required: Object.entries(fields).filter(([, f]) => !f.optional).map(([k]) => k),
  additionalProperties: false,
});

/** Типы значений. Объекты, массивы, `null` и варианты годятся для аргументов и результатов функций, но не для полей таблиц. */
export const v = {
  /** Исход вызова, переданный в поле аргументов шага задания. */
  result: <T>(value: Validator<T, false>) => make<Result<T, AppFailure>, false>({ type: "result", value: value.schema }, false),
  /** HTTP-ответ для шага, который продолжит ctx.job.call(http.fetch, request). */
  fetchResponse: () => make<FetchResponse, false>({ type: "fetchResponse" }, false),
  string: () => make<string, false>({ type: "string" }, false),
  number: () => make<number, false>({ type: "number" }, false),
  boolean: () => make<boolean, false>({ type: "boolean" }, false),
  /**
   * Загруженный файл (внутри строка uuid). В таблице поле принимает только файл этого приложения, загруженный и
   * подтверждённый этим же пользователем (`ctx.actor`). Показать: `ctx.files.url(id)`, загрузить: `pachca.files.upload(via, file)`.
   */
  file: () => make<FileId, false>({ type: "string", format: "uuid", "x-file": true }, false),
  /** Ссылка на документ таблицы. Что документ существует, не проверяется: для этого `v.ref`. */
  id: <N extends string>(table: N) => make<Id<N>, false>({ type: "integer", minimum: 1, "x-table": table }, false),
  /**
   * Проверяемая ссылка на документ таблицы (тип как у `v.id`). В поле таблицы `insert` и `patch` отклоняются кодом
   * `platform_ref_missing` (422), если документа нет, а `delete` документа, на который ссылаются, кодом `platform_ref_in_use` (409).
   * Загрузка версии проверяет существующие ссылки, как остальные данные. В аргументах и результатах это `v.id`.
   */
  ref: <N extends string>(table: N) => make<Id<N>, false>({ type: "integer", minimum: 1, "x-table": table, "x-ref": true }, false),
  /** `null`: например, результат функции, которая ничего не нашла, `v.union(doc(schema, "tasks"), v.null())`. */
  null: () => make<null, false>({ type: "null" }, false),
  /** Объект с заданными полями, лишних полей быть не может. Поля описания доступны как `.fields`. */
  object: <const F extends FieldsDef>(fields: F): ObjectValidator<F> => makeObject(fields),
  /** Массив значений одного типа. */
  array: <T>(items: Validator<T, false>) => make<T[], false>({ type: "array", items: items.schema }, false),
  /** Значение подходит под одно из описаний: `v.union(v.string(), v.null())`. */
  union: <const M extends readonly [Validator<any, false>, Validator<any, false>, ...Validator<any, false>[]]>(...members: M) =>
    make<TypeOf<M[number]>, false>({ anyOf: members.map((m) => m.schema) }, false),
  /** Поле можно не передавать. В `patch` значение `null` очищает поле. */
  optional: <T>(inner: Validator<T, false>) => make<T, true>(inner.schema, true),
};

export type TypeOf<V> = V extends Validator<infer T, any> ? T : never;
type OptionalKeys<F extends FieldsDef> = { [K in keyof F]: F[K]["optional"] extends true ? K : never }[keyof F];
export type Flatten<T> = { [K in keyof T]: T[K] } & {};

/** Поля для `patch`: любые из документа, необязательные можно очистить значением `null`. */
export type PatchOf<F extends FieldsDef> = Flatten<
  { [K in Exclude<keyof F, OptionalKeys<F>>]?: TypeOf<F[K]> } & { [K in OptionalKeys<F>]?: TypeOf<F[K]> | null }
>;

/** Значение объекта по его описанию. */
export type Infer<F extends FieldsDef> = Flatten<
  { [K in Exclude<keyof F, OptionalKeys<F>>]: TypeOf<F[K]> } & { [K in OptionalKeys<F>]?: TypeOf<F[K]> }
>;

export type Id<N extends string> = number & { readonly __table: N };

/** Идентификатор файла приложения (uuid сессии загрузки). */
export type FileId = string & { readonly __file: true };
