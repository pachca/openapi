import {
  connection, createFunctions, defineSchema, defineTable, v,
  type Actor, type AppInfo, type DbReader, type DbWriter, type FilesReader, type FilesWriter, type Scheduler, type Schema, type UploadSession,
} from '../src/server.ts';
import type { PachcaApi } from '../src/generated/pachca.ts';

// Ключи-символы это метки прав только для типов (см. DbReader), в значении ctx их нет
type All<T> = { readonly [K in keyof T & string]-?: true };
const keys = <T>(record: All<T>) => Object.keys(record).sort();

// Состав ctx каждого вида при всех объявлениях, которые вид принимает: тип ctx выводит строитель функции
const schema = defineSchema({ t: defineTable({ x: v.string() }) });
const { query, mutation, action, job, widget } = createFunctions<typeof schema, PachcaApi, 't.f', { crm: { 'deals.count': { args: {}; returns: number } } }>();
const api = connection({ host: 'api.example.com', secret: 'KEY', header: 'Authorization' });
// Без формы в параметре: тип объявления не подсказывает строителю результат, его выводит обработчик
const run = (def: unknown) => (def as { handler: (ctx: never, args: {}) => unknown }).handler(undefined as never, {}) as Record<string, string[]>;

const q = run(query({ docs: 'q', callers: { ui: true }, db: { read: ['t'] }, files: 'read', args: {},
  handler: (ctx) => ({ ctx: keys<typeof ctx>({ actor: true, app: true, db: true, files: true }) }) }));
const m = run(mutation({ docs: 'm', callers: { ui: true }, db: { write: ['t'] }, files: 'write', scheduler: { bot: ['t.f'] }, args: {},
  handler: (ctx) => ({ ctx: keys<typeof ctx>({ actor: true, app: true, db: true, files: true, scheduler: true }) }) }));
const a = run(action({ docs: 'a', callers: { ui: true }, files: 'write', pachca: { as: { quiz: ['chats:read'] }, bot: ['chats:read'], user: ['chats:read'] }, apps: { crm: { user: ['deals.count'], bot: ['deals.count'] } }, fetch: [api], calls: ['t.f'], args: {},
  handler: (ctx) => ({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, fetch: true, files: true, pachca: true, runMutation: true, runQuery: true, scheduler: true }),
    pachca: keys<typeof ctx.pachca>({ as: true, bot: true, user: true }),
  }) }));
// Ответ виджета это блоки: ключи ctx приходят их текстом
const w = run(widget({ docs: 'w', files: 'write', pachca: { as: { quiz: ['chats:read'] }, bot: ['chats:read'], user: ['chats:read'] }, fetch: [api], calls: ['t.f'], args: {},
  handler: (ctx) => ({ blocks: keys<typeof ctx>({ actor: true, app: true, fetch: true, files: true, pachca: true, runMutation: true, runQuery: true, scheduler: true }).map((text) => ({ type: 'text' as const, text })) }) })) as unknown as { blocks: { text: string }[] };
const b = run(job({ docs: 'b', files: 'write', pachca: { as: { quiz: ['chats:read'] }, user: ['chats:read'], bot: ['chats:read'] }, apps: { crm: { bot: ['deals.count'] } }, fetch: [api], calls: ['t.f'], args: {},
  handler: (ctx) => ({
    ctx: keys<typeof ctx>({ actor: true, app: true, apps: true, fetch: true, files: true, job: true, pachca: true, runMutation: true, runQuery: true, scheduler: true }),
    pachca: keys<typeof ctx.pachca>({ as: true, bot: true, user: true }),
  }) }));

export const ctx = {
  query: q.ctx,
  mutation: m.ctx,
  action: a.ctx,
  job: b.ctx,
  background: b.ctx!.filter((k) => k !== "job"),
  widget: w.blocks.map((x) => x.text),
  'action.pachca': a.pachca,
  'job.pachca': b.pachca,
  'background.pachca': b.pachca!.filter((k) => k !== 'user'),
  // Стороны Пачки у виджета те же, что у действия
  'widget.pachca': a.pachca,
  'db.reader': keys<DbReader<Schema>>({ get: true, query: true }),
  'db.writer': keys<DbWriter<Schema>>({ delete: true, get: true, insert: true, patch: true, query: true }),
  'files.reader': keys<FilesReader>({ metadata: true, url: true }),
  'files.writer': keys<FilesWriter>({ delete: true, generateUploadUrl: true, metadata: true, url: true }),
  'job.scheduler': keys<Scheduler<{ continue: ["next"] }>>({ cancel: true, continue: true, create: true, list: true, pause: true, resume: true, update: true }),
  scheduler: keys<Scheduler>({ cancel: true, create: true, list: true, pause: true, resume: true, update: true }),
  app: keys<AppInfo>({ id: true, url: true }),
  actor: keys<Actor>({ audiences: true, id: true, role: true, via: true }),
};

export const upload = {
  session: keys<UploadSession>({ downloadUrl: true, presignedUpload: true, strategy: true, uploadUrl: true, uploadUuid: true }),
  presigned: keys<NonNullable<UploadSession['presignedUpload']>>({ completeUrl: true, expiresAt: true, headers: true, method: true, url: true }),
  strategies: keys<Record<UploadSession['strategy'][number], true>>({ presigned_upload: true, upload_url: true }),
  request: keys<Parameters<FilesWriter['generateUploadUrl']>[0]>({ checksum: true, contentType: true, filename: true, size: true, temporary: true }),
};
