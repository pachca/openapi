import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { vi } from 'vitest';
import { json } from './apps.js';

type Row = { _id: number; _creationTime: number; [field: string]: any };
type Ref = { _name: string };
type Fn = { kind: string; handler: (ctx: unknown, args: unknown) => unknown };
/** Запрос к API Пачки, как его отдаёт платформе `ctx.pachca`: поля в snake_case. */
type PachcaCall = { method: string; path: string; body?: any };
type PachcaReply = { status: number; data?: unknown };
export type Person = { id: string; role?: string; audiences?: string[] };

export interface Outside {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  pachca?: (call: PachcaCall) => PachcaReply | Promise<PachcaReply>;
}

/** Документы без поля индекса стоят первыми. */
const compare = (a: any, b: any) => (a === b ? 0 : a === undefined ? -1 : b === undefined ? 1 : a < b ? -1 : 1);

/**
 * Платформа в памяти для собранного приложения: таблицы с индексами из `dist/schema.json`, откат мутации, одна очередь
 * заданий и часы теста (`vi.useFakeTimers`). Проверяет код примеров, а не платформу: аудитории, лимиты, типы документов и
 * повтор мутации при конфликте остаются ей.
 */
export async function memory(dir: string, outside: Outside = {}) {
  const { functions } = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'dist', 'app.js')).href)) as { functions: Record<string, Fn> };
  const schema = json(dir, 'schema.json').tables as Record<string, { indexes: Record<string, string[]> }>;
  let tables = Object.fromEntries(Object.keys(schema).map((t) => [t, [] as Row[]]));
  let last = 0;

  const query = (table: string) => {
    let rows = [...tables[table]!];
    let fields: string[] = [];
    let sign = 1;
    const sorted = () => {
      const by = [...fields, '_id'];
      return rows
        .sort((a, b) => sign * (by.map((f) => compare(a[f], b[f])).find((d) => d !== 0) ?? 0))
        .map((row) => ({ ...row }));
    };
    const q = {
      withIndex: (name: string, range?: (q: unknown) => unknown) => {
        fields = schema[table]!.indexes[name]!;
        let used = 0;
        const builder = {
          eq: (field: string, value: unknown) => {
            if (field !== fields[used++]) throw new Error(`${table}.${name}: условие на ${field} не по порядку полей индекса`);
            rows = rows.filter((row) => row[field] === value);
            return builder;
          },
        };
        range?.(builder);
        return q;
      },
      order: (direction: string) => {
        sign = direction === 'desc' ? -1 : 1;
        return q;
      },
      collect: async () => sorted(),
      take: async (n: number) => sorted().slice(0, n),
      first: async () => sorted()[0] ?? null,
    };
    return q;
  };

  const db = {
    query,
    get: async (table: string, id: number) => {
      const row = tables[table]!.find((r) => r._id === id);
      return row ? { ...row } : null;
    },
    insert: async (table: string, doc: Record<string, unknown>) => {
      tables[table]!.push({ ...doc, _id: ++last, _creationTime: Date.now() });
      return last;
    },
    patch: async (table: string, id: number, fields: Record<string, unknown>) => {
      const row = tables[table]!.find((r) => r._id === id);
      if (!row) throw new Error(`${table}: документа ${id} нет`);
      for (const [field, value] of Object.entries(fields)) {
        if (value === null) delete row[field];
        else if (value !== undefined) row[field] = value;
      }
    },
    delete: async (table: string, id: number) => {
      tables[table] = tables[table]!.filter((r) => r._id !== id);
    },
  };

  const runAt = (at: number, ref: Ref, args: unknown) => db.insert('_scheduled', { fn: ref._name, args: JSON.stringify(args), actor: '', runAt: at, state: 'pending' });
  const scheduler = {
    runAt,
    runAfter: (ms: number, ref: Ref, args: unknown) => runAt(Date.now() + ms, ref, args),
    /** Отменяет задание, которое ещё не началось. */
    cancel: async (id: number) => {
      if (!pending().some((job) => job._id === id)) return false;
      await db.patch('_scheduled', id, { state: 'canceled' });
      return true;
    },
  };

  async function run(name: string, args: unknown, actor: unknown): Promise<any> {
    const fn = functions[name];
    if (!fn) throw new Error(`функции ${name} нет`);
    const inner = (ref: Ref, a: unknown) => run(ref._name, a, actor);
    const request = async (call: PachcaCall) => (outside.pachca ? outside.pachca(call) : { status: 201, data: { data: { id: 1 } } });
    const ctx = {
      actor, db, scheduler, runQuery: inner, runMutation: inner, fetch: outside.fetch, pachca: { bot: { request } },
      app: { id: '1', url: 'https://app.pachca.com/app/1' },
    };
    if (!/mutation$/i.test(fn.kind)) return fn.handler(ctx, args);
    const before = structuredClone(tables);
    try {
      return await fn.handler(ctx, args);
    } catch (e) {
      tables = before;
      throw e;
    }
  }

  const pending = () => tables._scheduled!.filter((job) => job.state === 'pending').sort((a, b) => a.runAt - b.runAt || a._id - b._id);

  /** Выполняет одно задание, если его срок наступит до `until`, и переводит на этот срок часы. */
  async function next(until = Date.now()): Promise<boolean> {
    const job = pending()[0];
    if (!job || job.runAt > until) return false;
    vi.setSystemTime(Math.max(Date.now(), job.runAt));
    await db.patch('_scheduled', job._id, { state: 'running' });
    const end = await run(job.fn, JSON.parse(job.args), null).then(
      () => ({ state: 'success' }),
      (e: unknown) => ({ state: 'failed', error: String(e) })
    );
    await db.patch('_scheduled', job._id, end);
    return true;
  }

  return {
    db,
    next,
    /** Вызов с экрана от имени сотрудника. */
    call: (name: string, args: unknown, person: Person) => run(name, args, { role: 'user', audiences: [], via: null, ...person }),
    rows: (table: string) => tables[table]!.map((row) => ({ ...row })),
    /** Задания, которые ждут срока, по порядку запуска. */
    pending: () => pending().map((job) => job.fn as string),
    /** Проходит столько миллисекунд: задания выполняются в свой срок. */
    async pass(ms: number) {
      const until = Date.now() + ms;
      while (await next(until));
      vi.setSystemTime(until);
    },
    /** Платформа не запустила ближайшее задание: например, у сотрудника пропал доступ. */
    refuse: () => db.patch('_scheduled', pending()[0]!._id, { state: 'failed', errorCode: 'access_changed' }),
  };
}
