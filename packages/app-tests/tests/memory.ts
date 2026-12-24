import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { vi } from 'vitest';
import { json } from './apps.js';

type Row = { _id: number; _creationTime: number; [field: string]: any };
type Ref = { _name: string };
type Fn = { kind: string; handler: (ctx: unknown, args: unknown) => unknown };
/** Запрос к API Пачки, как его отдаёт платформе `ctx.pachca`: поля в snake_case. */
type PachcaCall = { method: string; path: string; query?: Record<string, string | string[]>; body?: any };
type PachcaReply = { status: number; data?: unknown };
export type Person = { id: string; role?: string; audiences?: string[] };

/** Личный запуск, у которого платформа отняла доступ: обращения откажут этой ошибкой. */
type Live = { actor: string; stop: AbortController };

export interface Outside {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  pachca?: (call: PachcaCall, side: 'user' | 'bot') => PachcaReply | Promise<PachcaReply>;
  /** Функция другого приложения: имя привязки, сторона, функция и аргументы. Повтор с тем же ключом сюда не дойдёт. */
  apps?: (app: string, side: 'user' | 'bot', fn: string, args: any, options: { idempotencyKey?: string }) => unknown;
}

const coded = (message: string, code: string, status = 403) => Object.assign(new Error(message), { code, status });

/** Документы без поля индекса стоят первыми. */
const compare = (a: any, b: any) => (a === b ? 0 : a === undefined ? -1 : b === undefined ? 1 : a < b ? -1 : 1);

/**
 * Платформа в памяти для собранного приложения: таблицы с индексами из `dist/schema.json`, откат мутации, одна очередь
 * заданий, расписания и часы теста (`vi.useFakeTimers`). Проверяет код примеров, а не платформу: аудитории, лимиты, типы
 * документов и повтор мутации при конфликте остаются ей. Срок у расписания с `cron` наступает по команде теста (`fire`).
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

  const live = new Map<number, Live>();

  /** Ответы и отказы по ключу повтора: на тот же ключ приходит прежний исход, как у платформы в течение 10 минут. */
  const outcomes = new Map<string, Promise<unknown>>();
  const callApp = async (...call: Parameters<NonNullable<Outside['apps']>>) => {
    const [app, side, fn, , { idempotencyKey: key } = {}] = call;
    const id = `${app} ${side} ${fn} ${key}`;
    const outcome = (key && outcomes.get(id)) || Promise.resolve().then(() => outside.apps!(...call));
    if (key) outcomes.set(id, outcome);
    return outcome;
  };

  /** Расписания: личное создаёт только живой вызов сотрудника, имя у каждого сотрудника своё. */
  const schedules = (actor: Person | null, job: Row | null) => {
    const row = (id: number) => tables._schedules!.find((r) => r._id === id);
    const waiting = (id: number) => tables._scheduled!.filter((r) => r.schedule === id && r.state === 'pending');
    const drop = async (id: number, errorCode: string) => {
      for (const r of waiting(id)) await db.patch('_scheduled', r._id, { state: 'canceled', errorCode });
    };
    return {
      create: async ({ name, title, as, run: ref, args, at, cron, timezone, every, after }: any) => {
        if (as === 'user' && (!actor || job)) throw coded('Личное расписание создаёт сам сотрудник', 'user_required');
        const owner = as === 'user' ? actor!.id : '';
        const fields = { fn: ref._name, args: JSON.stringify(args), as, at, cron, timezone, every: every && JSON.stringify(every), after: after && JSON.stringify(after) };
        const old = tables._schedules!.find((r) => r.name === name && r.actor === owner);
        if (old && Object.entries(fields).every(([k, v]) => old[k] === v)) return old._id;
        if (old) throw coded(`расписание ${name} уже есть`, 'schedule_exists', 409);
        return db.insert('_schedules', { source: 'app', name, title, missed: 'skip', state: 'active', actor: owner, nextRunAt: at, ...fields });
      },
      update: async (id: number, { cron, timezone, title }: any) => {
        if (!row(id)) return false;
        await db.patch('_schedules', id, { cron, timezone, title });
        return true;
      },
      pause: async (id: number) => {
        if (!row(id)) return false;
        await drop(id, 'paused');
        await db.patch('_schedules', id, { state: 'paused' });
        return true;
      },
      resume: async (id: number) => {
        if (!row(id)) return false;
        await db.patch('_schedules', id, { state: 'active', pauseReason: null });
        return true;
      },
      remove: async (id: number) => {
        if (!row(id)) return false;
        await drop(id, 'removed');
        await db.delete('_schedules', id);
        return true;
      },
    };
  };
  /** Срок расписания наступил: запуск встаёт в очередь. */
  const enqueue = async (plan: Row) => {
    await db.insert('_scheduled', { fn: plan.fn, args: plan.args, actor: plan.actor, as: plan.as, runAt: plan.at ?? Date.now(), state: 'pending', schedule: plan._id, scheduleName: plan.name });
    if (plan.at !== undefined) await db.patch('_schedules', plan._id, { state: 'done', nextRunAt: null });
  };
  const due = () => tables._schedules!.filter((plan) => plan.state === 'active' && plan.nextRunAt !== undefined).sort((a, b) => a.nextRunAt - b.nextRunAt);

  const runAt = (at: number, ref: Ref, args: unknown) => db.insert('_scheduled', { fn: ref._name, args: JSON.stringify(args), actor: '', runAt: at, state: 'pending' });
  const queue = {
    runAt,
    runAfter: (ms: number, ref: Ref, args: unknown) => runAt(Date.now() + ms, ref, args),
    /** Отменяет задание, которое ещё не началось. */
    cancel: async (id: number) => {
      if (!pending().some((job) => job._id === id)) return false;
      await db.patch('_scheduled', id, { state: 'canceled' });
      return true;
    },
  };

  async function run(name: string, args: unknown, actor: Person | null, job: Row | null = null): Promise<any> {
    const fn = functions[name];
    if (!fn) throw new Error(`функции ${name} нет`);
    const held = job && live.get(job._id);
    /** Обращение запуска к платформе: у прерванного личного запуска оно откажет. */
    const guard = <A extends unknown[], R>(call: (...args: A) => R) => (...args: A): R => {
      if (held?.stop.signal.aborted) throw held.stop.signal.reason;
      return call(...args);
    };
    const guarded = <T extends object>(methods: T) => Object.fromEntries(Object.entries(methods).map(([k, f]) => [k, guard(f as (...a: any[]) => unknown)])) as T;
    const inner = guard((ref: Ref, a: unknown) => run(ref._name, a, actor, job));
    const side = (as: 'user' | 'bot') => ({
      request: guard(async (call: PachcaCall) => (outside.pachca ? outside.pachca(call, as) : { status: 201, data: { data: { id: 1 } } })),
    });
    const plan = job?.schedule === undefined ? null : tables._schedules!.find((r) => r._id === job.schedule);
    const ctx = {
      actor, db: guarded(db), scheduler: guarded({ ...queue, ...schedules(actor, job) }), runQuery: inner, runMutation: inner,
      fetch: outside.fetch && guard((url: string, init: RequestInit = {}) => {
        const signals = [init.signal, held?.stop.signal].filter((signal) => !!signal);
        return outside.fetch!(url, signals.length ? { ...init, signal: AbortSignal.any(signals) } : init);
      }),
      pachca: { bot: side('bot'), ...(actor && { user: side('user') }) },
      apps: guard(callApp),
      app: { id: '1', url: 'https://app.pachca.com/app/1' },
      run: job && { id: job._id, runAt: job.runAt, startedAt: Date.now(), schedule: plan ? { id: plan._id, name: plan.name, timezone: plan.timezone ?? null } : null },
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
  const employee = (person: Person) => ({ role: 'user', audiences: [], via: null, ...person });

  /** Выполняет одно задание, если его срок наступит до `until`, и переводит на этот срок часы. */
  async function next(until = Date.now()): Promise<boolean> {
    for (const plan of due()) if (plan.nextRunAt <= until) await enqueue(plan);
    const job = pending()[0];
    if (!job || job.runAt > until) return false;
    vi.setSystemTime(Math.max(Date.now(), job.runAt));
    await db.patch('_scheduled', job._id, { state: 'running' });
    const stop = new AbortController();
    if (job.as === 'user') live.set(job._id, { actor: job.actor, stop });
    const end = await run(job.fn, JSON.parse(job.args), job.as === 'user' ? employee({ id: job.actor }) : null, job).then(
      () => ({ state: 'success' }),
      (e: any) => ({ state: 'failed', error: String(e), errorCode: e?.isAppError ? e.code : 'job_failed' })
    );
    live.delete(job._id);
    const code = stop.signal.aborted ? stop.signal.reason.code : null;
    await db.patch('_scheduled', job._id, code ? { state: code === 'stopped' ? 'canceled' : 'failed', errorCode: code } : end);
    return true;
  }

  return {
    db,
    next,
    /** Вызов с экрана от имени сотрудника. */
    call: (name: string, args: unknown, person: Person) => run(name, args, employee(person)),
    /** Вебхук или событие Пачки: сотрудника нет. */
    event: (name: string, event: unknown) => run(name, event, null),
    rows: (table: string) => tables[table]!.map((row) => ({ ...row })),
    /** Задания, которые ждут срока, по порядку запуска. */
    pending: () => [...pending(), ...due()].map((job) => job.fn as string),
    /** Наступил срок расписания с таким именем. */
    fire: (name: string) => enqueue(tables._schedules!.find((plan) => plan.name === name && plan.state === 'active')!),
    /** Сотрудник отозвал согласие, потерял доступ (`access_changed`) или остановил запуск в настройках Пачки (`stopped`). */
    async revoke(person: Person, code: 'consent_required' | 'access_changed' | 'stopped' = 'consent_required') {
      for (const held of live.values()) if (held.actor === person.id) held.stop.abort(coded('Запуск прекращён', code));
      if (code === 'stopped') return;
      for (const plan of tables._schedules!) if (plan.actor === person.id && plan.state === 'active') await db.patch('_schedules', plan._id, { state: 'paused', pauseReason: code });
    },
    /** Проходит столько миллисекунд: задания выполняются в свой срок. */
    async pass(ms: number) {
      const until = Date.now() + ms;
      let jobs = 0;
      while (await next(until)) if (++jobs > 1000) throw new Error('цепочка заданий не заканчивается');
      vi.setSystemTime(until);
    },
    /** Платформа не запустила ближайшее задание: например, у сотрудника пропал доступ. */
    async refuse() {
      for (const plan of due()) await enqueue(plan);
      await db.patch('_scheduled', pending()[0]!._id, { state: 'failed', errorCode: 'access_changed' });
    },
  };
}
