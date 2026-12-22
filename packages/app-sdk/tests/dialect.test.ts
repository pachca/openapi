import { expect, test } from 'vitest';
import ctxFixture from '../contract/ctx.json' with { type: 'json' };
import dialect from '../contract/dialect.json' with { type: 'json' };
import files from '../contract/files.json' with { type: 'json' };
import { defineSchema, defineTable, doc, v, type Validator } from '../src/server.ts';
import { ctx, upload } from './ctx.ts';
import { same } from './contract.ts';

const built: Record<string, Validator> = {
  'string()': v.string(),
  'string({ min: 1, max: 5 })': v.string({ min: 1, max: 5 }),
  'string().describe("Текст")': v.string().describe('Текст'),
  'number()': v.number(),
  'number({ min: 0, max: 100 })': v.number({ min: 0, max: 100 }),
  'number({ min: 1, integer: true })': v.number({ min: 1, integer: true }),
  'enum(["open", "done"])': v.enum(['open', 'done']),
  'boolean()': v.boolean(),
  'file()': v.file(),
  'id("tasks")': v.id('tasks'),
  'ref("tasks")': v.ref('tasks'),
  'optional(string())': v.optional(v.string()),
  'array(id("tasks"))': v.array(v.id('tasks')),
  'object({ text: string(), note: optional(string()) })': v.object({ text: v.string(), note: v.optional(v.string()) }),
  'object({})': v.object({}),
  'null()': v.null(),
  'union(string(), null())': v.union(v.string(), v.null()),
  'union(string({ max: 5 }), null())': v.union(v.string({ max: 5 }), v.null()),
  'array(union(id("tasks"), object({})))': v.array(v.union(v.id('tasks'), v.object({}))),
};

test('v строит JSON Schema из dialect.json', () => {
  same('dialect.json', 'список значений', dialect.values.map((c) => c.v), Object.keys(built));
  for (const c of dialect.values) {
    same('dialect.json', `v.${c.v}`, { schema: built[c.v]!.schema, optional: built[c.v]!.optional }, { schema: c.schema, optional: c.optional });
  }
});

test('у каждого метода v есть образец в dialect.json', () => {
  const missing = Object.keys(v).filter((name) => !dialect.values.some((c) => new RegExp(`\\b${name}\\(`).test(c.v)));
  same('dialect.json', 'методы v без образца', missing, []);
});

test('ошибка в ограничениях видна при сборке', () => {
  expect(() => v.string({ min: -1 })).toThrow('v.string: min это целое число от 0, получено -1');
  expect(() => v.string({ max: 1.5 })).toThrow('v.string: max это целое число от 0, получено 1.5');
  expect(() => v.string({ min: 5, max: 1 })).toThrow('v.string: min 5 больше max 1');
  expect(() => v.number({ max: Infinity })).toThrow('v.number: max это конечное число, получено Infinity');
  expect(() => v.number({ min: 1, max: 0 })).toThrow('v.number: min 1 больше max 0');
  expect(() => v.enum([] as unknown as ['open'])).toThrow('v.enum: нужно хотя бы одно значение');
  expect(() => v.enum(['open', 'open'])).toThrow('v.enum: значение "open" повторяется');
});

test('ключевые слова диалекта: ровно те, что встречаются в схемах', () => {
  const seen = new Set<string>();
  const walk = (s: unknown) => {
    if (!s || typeof s !== 'object') return;
    for (const [k, val] of Object.entries(s)) {
      seen.add(k);
      if (k === 'properties') for (const p of Object.values(val as object)) walk(p);
      if (k === 'items') walk(val);
      if (k === 'anyOf') for (const p of val as unknown[]) walk(p);
    }
  };
  for (const c of Object.values(built)) walk(c.schema);
  same('dialect.json', 'ключевые слова', [...seen].sort(), dialect.keywords);
});

test('состав ctx по видам функций (ctx.json)', () => {
  same('ctx.json', 'ctx', ctx, ctxFixture);
});

test('сессия загрузки файла (files.json)', () => {
  same('files.json', 'способы загрузки', upload.strategies, [...files.strategies].sort());
  same('files.json', 'поля запроса generateUploadUrl', Object.keys(files.request).every((k) => upload.request.includes(k)), true);
  same('files.json', 'поля запроса временного файла', Object.keys(files.temporaryRequest).every((k) => upload.request.includes(k)), true);
  same('files.json', 'временный файл с downloadUrl', typeof files.sessions.temporary.downloadUrl, 'string');
  for (const [name, s] of Object.entries(files.sessions)) {
    same('files.json', `${name}: поля сессии`, Object.keys(s).every((k) => upload.session.includes(k)), true);
    same('files.json', `${name}: способы из списка`, s.strategy.every((x) => files.strategies.includes(x)), true);
    const p = (s as { presignedUpload?: object }).presignedUpload;
    if (p) same('files.json', `${name}: поля presignedUpload`, Object.keys(p).sort(), upload.presigned);
  }
});

test('doc: документ таблицы это объект с _id, _creationTime и полями таблицы, добавочные поля через .fields', () => {
  const schema = defineSchema({ tasks: defineTable({ text: v.string(), note: v.optional(v.string()) }) });
  const fields = { _id: v.id('tasks'), _creationTime: v.number(), text: v.string(), note: v.optional(v.string()) };
  expect(doc(schema, 'tasks')).toMatchObject({ schema: v.object(fields).schema, optional: false });
  expect(Object.keys(doc(schema, 'tasks').fields)).toEqual(Object.keys(fields));
  expect(v.object({ ...doc(schema, 'tasks').fields, owner: v.string() }).schema).toEqual(v.object({ ...fields, owner: v.string() }).schema);
  const described = doc(schema, 'tasks').describe('Задача');
  expect(described.schema).toMatchObject({ description: 'Задача', type: 'object' });
  expect(Object.keys(described.fields)).toEqual(Object.keys(fields));
  expect(() => doc(schema, 'missing' as 'tasks')).toThrow('doc: таблицы missing нет в схеме');
});
