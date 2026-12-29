import { ok as success } from "../src/server.ts";
import {
  app, connection, createFunctions, defineSchema, defineTable, v,
  type Actor, type AppInfo, type DbReader, type DbWriter, type FilesReader, type FilesWriter, type FunctionRef, type Schema, type UploadSession, type Validator,
} from '../src/server.ts';
import type { PachcaApi } from '../src/generated/pachca.ts';

/** Как `_generated/apps.ts`: контракт другого приложения. */
declare module '../src/server.ts' {
  interface AppContracts {
    qwertyuiop12: { deals: { count: { kind: 'query'; args: {}; returns: Validator<number, false> }; load: { kind: 'job'; args: {}; returns: Validator<number, false> } } };
  }
}
const crmApp = app({ id: 'qwertyuiop12' });

// Ключи-символы это метки прав только для типов (см. DbReader), в значении ctx их нет
type All<T> = { readonly [K in keyof T & string]-?: true };
const keys = <T>(record: All<T>) => Object.keys(record).sort();

// Состав ctx каждого вида при всех объявлениях, которые вид принимает: тип ctx выводит строитель функции
const schema = defineSchema({ t: defineTable({ x: v.string() }) });
const { query, mutation, action, job, widget, pachcaEvent, webhook } = createFunctions<typeof schema, PachcaApi, 't.f' | 't.run'>();
const api = connection({ host: 'api.example.com', secret: 'KEY', header: 'Authorization' });
const task = { _name: 't.run' } as FunctionRef<'job', {}, null, 't.run'>;
// Без формы в параметре: тип объявления не подсказывает строителю результат, его выводит обработчик
const run = (def: unknown) => ((def as { handler: (ctx: never, args: {}) => unknown }).handler(undefined as never, {}) as { value: Record<string, string[]> }).value;

const q = run(query({ docs: 'q', callers: { ui: true }, db: { read: ['t'] }, files: 'read', schedules: { list: true }, args: {},
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, db: true, files: true, schedules: true }),
    schedules: keys<typeof ctx.schedules>({ get: true, list: true }),
  })) }));
const m = run(mutation({ docs: 'm', callers: { ui: true }, db: { write: ['t'] }, files: 'write', schedules: { list: true, bot: [task] }, args: {},
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, db: true, files: true, schedules: true }),
    schedules: keys<typeof ctx.schedules>({ cancel: true, create: true, get: true, list: true, pause: true, resume: true, update: true }),
  })) }));
const a = run(action({ docs: 'a', callers: { ui: true }, files: 'write', pachca: { as: { quiz: ['chats:read'] }, bot: ['chats:read'], user: ['chats:read'] }, apps: { user: [crmApp.deals.count], bot: [crmApp.deals.count] }, fetch: [api], calls: ['t.f'], schedules: { list: true }, args: {},
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, fetch: true, files: true, pachca: true, runMutation: true, runQuery: true, schedules: true }),
    pachca: keys<typeof ctx.pachca>({ as: true, bot: true, user: true }),
  })) }));
// Ответ виджета это блоки: ключи ctx приходят их текстом
const w = run(widget({ docs: 'w', files: 'write', pachca: { as: { quiz: ['chats:read'] }, bot: ['chats:read'], user: ['chats:read'] }, fetch: [api], calls: ['t.f'], schedules: { list: true }, args: {},
  handler: (ctx) => success(({ blocks: keys<typeof ctx>({ actor: true, app: true, fetch: true, files: true, pachca: true, runMutation: true, runQuery: true, schedules: true }).map((text) => ({ type: 'text' as const, text })) })) })) as unknown as { blocks: { text: string }[] };
const jobKeys = { attempt: true, call: true, deadline: true, id: true, next: true, scheduleId: true, scheduledAt: true, startedAt: true, step: true, stepId: true } as const;
const b = run(job({ docs: 'b', type: 'action', files: 'write', pachca: { as: { quiz: ['chats:read'] }, user: ['chats:read'], bot: ['chats:read'] }, apps: { user: [crmApp.deals.load], bot: [crmApp.deals.count] }, fetch: [api], calls: ['t.f'], schedules: { list: true }, args: {},
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, fetch: true, files: true, job: true, pachca: true, runMutation: true, runQuery: true, schedules: true }),
    pachca: keys<typeof ctx.pachca>({ as: true, bot: true, user: true }),
    job: keys<typeof ctx.job>(jobKeys),
    schedules: keys<typeof ctx.schedules>({ cancel: true, get: true, list: true, pause: true }),
  })) }));
const t = run(job({ docs: 't', type: 'mutation', db: { write: ['t'] }, files: 'write', apps: { bot: [crmApp.deals.load] }, calls: [task], args: {},
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, db: true, files: true, job: true, schedules: true }),
    job: keys<typeof ctx.job>(jobKeys),
    schedules: keys<typeof ctx.schedules>({ cancel: true, pause: true }),
  })) }));
const h = run(webhook({ docs: 'h', allow: ['10.0.0.1'], files: 'write', pachca: { as: { quiz: ['chats:read'] }, bot: ['chats:read'] }, apps: { bot: [crmApp.deals.count] }, fetch: [api], calls: ['t.f'], schedules: { list: true, bot: [task] },
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, fetch: true, files: true, pachca: true, runMutation: true, runQuery: true, schedules: true }),
    pachca: keys<typeof ctx.pachca>({ as: true, bot: true }),
  })) }));
const d = run(pachcaEvent({ docs: 'd', match: { event: 'button.click' }, files: 'write', pachca: { as: { quiz: ['chats:read'] }, bot: ['chats:read'], user: ['chats:read'] }, apps: { user: [crmApp.deals.count] }, fetch: [api], calls: ['t.f'], schedules: { list: true, user: [task] },
  handler: (ctx) => success(({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, fetch: true, files: true, pachca: true, runMutation: true, runQuery: true, schedules: true }),
    pachca: keys<typeof ctx.pachca>({ as: true, bot: true, user: true }),
  })) }));

export const ctx = {
  query: q.ctx,
  mutation: m.ctx,
  action: a.ctx,
  job: b.ctx,
  'job.transaction': t.ctx,
  background: h.ctx,
  direct: d.ctx,
  widget: w.blocks.map((x) => x.text),
  'action.pachca': a.pachca,
  'job.pachca': b.pachca,
  'background.pachca': h.pachca,
  'direct.pachca': d.pachca,
  // Стороны Пачки у виджета те же, что у действия
  'widget.pachca': a.pachca,
  'db.reader': keys<DbReader<Schema>>({ get: true, query: true }),
  'db.writer': keys<DbWriter<Schema>>({ delete: true, get: true, insert: true, patch: true, query: true }),
  'files.reader': keys<FilesReader>({ metadata: true, url: true }),
  'files.writer': keys<FilesWriter>({ delete: true, generateUploadUrl: true, metadata: true, url: true }),
  schedules: m.schedules,
  'job.schedules': b.schedules,
  'job.transaction.schedules': t.schedules,
  'reader.schedules': q.schedules,
  'job.job': b.job,
  app: keys<AppInfo>({ id: true, url: true }),
  actor: keys<Actor>({ audiences: true, id: true, role: true, via: true }),
};

export const upload = {
  session: keys<UploadSession>({ downloadUrl: true, presignedUpload: true, strategy: true, uploadUrl: true, uploadUuid: true }),
  presigned: keys<NonNullable<UploadSession['presignedUpload']>>({ completeUrl: true, expiresAt: true, headers: true, method: true, url: true }),
  strategies: keys<Record<UploadSession['strategy'][number], true>>({ presigned_upload: true, upload_url: true }),
  request: keys<Parameters<FilesWriter['generateUploadUrl']>[0]>({ checksum: true, contentType: true, filename: true, size: true, temporary: true }),
};
