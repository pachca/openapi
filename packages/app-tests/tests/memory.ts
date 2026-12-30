import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { vi } from 'vitest';
import { json } from './apps.js';

type Row = { _id: number; _creationTime: number; [field: string]: any };
type Ref = { _name: string };
type Handler = (ctx: unknown, args: unknown) => unknown;
type Fn = { kind: string; type?: string; handler: Handler; steps?: Record<string, { type: string; handler: Handler }> };
type Options = { delay?: number };
/** Запрос к API Пачки, как его отдаёт платформе `ctx.pachca`: поля в snake_case. */
type PachcaCall = { method: string; path: string; body?: any };
type PachcaReply = { status: number; data?: unknown };
export type Person = { id: string; role?: string; audiences?: string[] };

type Time = { delay?: number; at?: number; interval?: number; cron?: string };
/** Правило расписания: `actor` исполнитель, `null` у бота, `by` кто его создал, `due` срок следующего запуска у повторяющегося. */
type Rule = Time & { handler: string; args: unknown; actor: Person | null; by?: string; state: 'active' | 'paused'; due?: number };
/** Чем запуск займётся дальше. `parent`: вложенное задание, чей результат ждёт этот запуск. */
type Work = { step: string | null; args: Record<string, unknown>; readyAt: number; hop: number; startedAt?: number; parent?: { run: number; field?: string } };

export interface Outside {
  fetch?: (url: string, request?: { body?: string }) => Promise<Response>;
  /** Файл, который сохранил отложенный `saveFile`. */
  file?: (args: { id: number }) => unknown;
  pachca?: (call: PachcaCall) => PachcaReply | Promise<PachcaReply>;
}

/** Срок всего запуска с шагами и ожиданием. */
const RUN_MS = 10 * 60_000;

/** Документы без поля индекса стоят первыми. */
const compare = (a: any, b: any) => (a === b ? 0 : a === undefined ? -1 : b === undefined ? 1 : a < b ? -1 : 1);

/** Описание перехода из `ctx.job.next` и `ctx.job.call`. */
class Next {
  constructor(readonly step: string, readonly args: Record<string, unknown>, readonly delay: number) {}
}
class Call {
  constructor(readonly fn: string, readonly args: Record<string, unknown>, readonly delay: number, readonly service?: string) {}
}

/**
 * Платформа в памяти для собранного приложения: таблицы с индексами из `dist/schema.json`, откат мутации, задания с шагами,
 * расписания (`delay`, `at`, `interval`) и часы теста (`vi.useFakeTimers`). Проверяет код примеров, а не платформу: аудитории,
 * лимиты, типы документов и повтор мутации при конфликте остаются ей.
 */
export async function memory(dir: string, outside: Outside = {}) {
  const { functions } = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'dist', 'app.js')).href)) as { functions: Record<string, Fn> };
  const schema = json(dir, 'schema.json').tables as Record<string, { indexes: Record<string, string[]> }>;
  const crons = Object.values((json(dir, 'app.json').crons ?? {}) as Record<string, Time & { handler: string; args: unknown }>);
  let tables = Object.fromEntries(Object.keys(schema).map((t) => [t, [] as Row[]]));
  let rules = new Map<string, Rule>();
  let work = new Map<number, Work>();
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

  const insert = (table: string, doc: Record<string, unknown>) => {
    tables[table]!.push({ ...doc, _id: ++last, _creationTime: Date.now() });
    return last;
  };
  const patch = (table: string, id: number, fields: Record<string, unknown>) => {
    const row = tables[table]!.find((r) => r._id === id);
    if (!row) throw new Error(`${table}: документа ${id} нет`);
    for (const [field, value] of Object.entries(fields)) {
      if (value === null) delete row[field];
      else if (value !== undefined) row[field] = value;
    }
  };
  const db = {
    query,
    get: async (table: string, id: number) => {
      const row = tables[table]!.find((r) => r._id === id);
      return row ? { ...row } : null;
    },
    insert: async (table: string, doc: Record<string, unknown>) => insert(table, doc),
    patch: async (table: string, id: number, fields: Record<string, unknown>) => patch(table, id, fields),
    delete: async (table: string, id: number) => {
      tables[table] = tables[table]!.filter((r) => r._id !== id);
    },
  };

  /** Ставит запуск в очередь и возвращает его номер. */
  const enqueue = (fn: string, args: unknown, { scheduleId, actor, by = actor?.id, runAt, parent }: { scheduleId?: string; actor: Person | null; by?: string; runAt: number; parent?: Work['parent'] }) => {
    const id = insert('_scheduled', { fn, scheduleId, args: JSON.stringify(args), as: actor ? 'user' : 'bot', initiatorId: by, runAt, state: 'pending', phase: runAt > Date.now() ? 'waiting' : 'ready' });
    work.set(id, { step: null, args: args as Work['args'], readyAt: runAt, hop: 0, parent });
    return id;
  };
  const addRule = ({ handler, args, delay, at, interval, cron }: Time & { handler: string; args: unknown }, actor: Person | null, by?: string) => {
    if (cron) throw new Error('расписание по календарю здесь не выполняется, проверяйте его обработчик');
    const id = `rule-${++last}`;
    rules.set(id, { handler, args, interval, actor, by, state: 'active', ...(interval ? { due: Date.now() + interval } : {}) });
    if (!interval) enqueue(handler, args, { scheduleId: id, actor, by, runAt: at ?? Date.now() + (delay ?? 0) });
    return id;
  };
  /** Снимает ожидающий запуск правила, а с `running` и начатый. */
  const stop = (scheduleId: string, states: string[]) => {
    for (const run of tables._scheduled!) if (run.scheduleId === scheduleId && states.includes(run.state)) finish(run._id, { state: 'canceled' });
  };
  /** Расписания бота и личные текущего исполнителя. Личное другого сотрудника отвечает как отсутствующее. */
  const ruleFor = (id: string, actor: Person | null) => {
    const rule = rules.get(id);
    return rule?.actor && rule.actor.id !== actor?.id ? undefined : rule;
  };
  const schedulesFor = (actor: Person | null, inJob: boolean) => ({
    create: async (input: Time & { handler: string; args: unknown; as: 'user' | 'bot' }) => {
      if (inJob) throw new Error('внутри job новые запуски не ставят');
      return addRule(input, input.as === 'user' ? actor : null, actor?.id);
    },
    list: async () => [...rules].filter(([id]) => ruleFor(id, actor)).map(([id, rule]) => ({ id, handler: rule.handler, as: rule.actor ? 'user' : 'bot', state: rule.state, nextAt: rule.due })),
    update: async (id: string, input: Time & { args: unknown }) => {
      const rule = ruleFor(id, actor);
      if (!rule) return false;
      Object.assign(rule, { args: input.args, interval: input.interval, due: Date.now() + input.interval! });
      return true;
    },
    resume: async (id: string) => {
      const rule = ruleFor(id, actor);
      if (rule) rule.state = 'active';
      return !!rule;
    },
    get: async (id: string, handler?: string) => {
      const rule = ruleFor(id, actor);
      if (!rule) return null;
      if (handler && handler !== rule.handler) throw Object.assign(new Error(`расписание запускает ${rule.handler}, а не ${handler}`), { code: 'incompatible' });
      return { id, handler: rule.handler, as: rule.actor ? 'user' : 'bot', state: rule.state, interval: rule.interval, nextAt: rule.due, args: rule.args };
    },
    pause: async (id: string) => {
      const rule = ruleFor(id, actor);
      if (!rule) return false;
      rule.state = 'paused';
      stop(id, ['pending']);
      return true;
    },
    cancel: async (id: string) => {
      if (!ruleFor(id, actor)) return false;
      stop(id, ['pending', 'running']);
      return rules.delete(id);
    },
  });

  async function execute(name: string, { type, handler }: { type: string; handler: Handler }, args: unknown, actor: Person | null, inJob: boolean, job?: unknown): Promise<any> {
    wake();
    const inner = (ref: Ref, a: unknown) => run(ref._name, a, actor, inJob);
    const request = async (call: PachcaCall) => (outside.pachca ? outside.pachca(call) : { status: 201, data: { data: { id: 1 } } });
    const ctx = {
      actor, db, job, schedules: schedulesFor(actor, inJob), runQuery: inner, runMutation: inner, fetch: outside.fetch, pachca: { bot: { request }, user: { request } },
      app: { id: '1', url: 'https://app.pachca.com/app/1' },
    };
    // Протокол обработчика возвращает Result, кроме переходов задания. При отказе откатываем мутацию.
    const invoke = async () => {
      const result = await handler(ctx, args);
      if (result instanceof Next || result instanceof Call) return result;
      const outcome = result as { ok: true; value: unknown } | { ok: false; error: { code: string; message: string } };
      if (!outcome.ok) throw Object.assign(new Error(outcome.error.message), outcome.error);
      return outcome.value;
    };
    if (type !== 'mutation') return invoke();
    const before = structuredClone({ tables, rules, work });
    try {
      return await invoke();
    } catch (e) {
      ({ tables, rules, work } = before);
      throw e;
    }
  }

  /** Обычная функция выполняется сразу, задание встаёт в очередь и отдаёт номер запуска. */
  async function run(name: string, args: unknown, actor: Person | null, inJob = false): Promise<any> {
    const fn = functions[name];
    if (!fn) throw new Error(`функции ${name} нет`);
    if (fn.kind === 'job') return enqueue(name, args, { scheduleId: `run-${++last}`, actor, runAt: Date.now() });
    return execute(name, { type: fn.kind, handler: fn.handler }, args, actor, inJob);
  }

  /** Записывает итог запуска. Результат вложенного задания уходит шагу родителя или становится его итогом. */
  function finish(id: number, end: { state: string; result?: unknown; error?: string; errorCode?: string }): void {
    const parent = work.get(id)?.parent;
    work.delete(id);
    patch('_scheduled', id, { ...end, result: end.result === undefined ? undefined : JSON.stringify(end.result), phase: null, finishedAt: Date.now() });
    const waiting = parent && work.get(parent.run);
    if (!parent || !waiting) return;
    if (!parent.field || end.state === 'canceled') return finish(parent.run, end);
    waiting.args = { ...waiting.args, [parent.field]: end.state === 'success' ? { ok: true, value: end.result } : { ok: false, error: { code: end.errorCode, message: end.error } } };
    waiting.readyAt = Math.max(waiting.readyAt, Date.now());
  }

  /** Долгий запрос и передача файла: ответ, каким его получит следующий шаг. */
  async function deferred({ service, args }: Call): Promise<unknown> {
    if (service !== 'http') return { ok: true, value: outside.file!(args as { id: number }) };
    const res = await outside.fetch!(args.url as string, args as { body?: string });
    return { ok: true, value: { status: res.status, headers: [...res.headers], body: Buffer.from(await res.arrayBuffer()).toString('base64') } };
  }

  /** Что вернул обработчик: итог, следующий шаг или вложенное задание. */
  function apply(id: number, current: Work, outcome: unknown): void {
    const nested = (call: Call, field?: string) =>
      enqueue(call.fn, call.args, { actor: actorOf(runOf(id)), by: runOf(id).initiatorId, runAt: Date.now() + call.delay, parent: { run: id, field } });
    if (outcome instanceof Next) {
      const field = Object.keys(outcome.args).find((key) => outcome.args[key] instanceof Call);
      const later = { ...current, step: outcome.step, args: outcome.args, hop: current.hop + 1, readyAt: Date.now() + outcome.delay };
      work.set(id, later);
      if (field) nested(outcome.args[field] as Call, field);
      patch('_scheduled', id, { step: outcome.step, phase: field || outcome.delay ? 'waiting' : 'ready' });
    } else if (outcome instanceof Call) {
      nested(outcome);
      patch('_scheduled', id, { phase: 'waiting' });
    } else finish(id, { state: 'success', result: outcome });
  }

  const runOf = (id: number) => tables._scheduled!.find((row) => row._id === id)!;
  /** От чьего имени идёт запуск: сотрудник с ролью и аудиториями или `null`, если это бот. */
  const actorOf = (row: Row): Person | null => (row.as === 'user' ? { role: 'user', audiences: [], ...people.get(row.initiatorId), id: row.initiatorId } : null);
  const children = (id: number) => [...work.values()].some((w) => w.parent?.run === id);
  /** Обработчики, которые ждут очереди или срока, по порядку запуска. */
  const queue = () => [...work].filter(([id]) => !children(id)).sort(([a, x], [b, y]) => x.readyAt - y.readyAt || a - b);

  /** Запуск, чей срок наступил, переходит из ожидания в очередь за местом. */
  function wake(): void {
    for (const [id, { readyAt }] of queue()) if (readyAt <= Date.now() && runOf(id).phase === 'waiting') patch('_scheduled', id, { phase: 'ready' });
  }

  /** Ставит запуски повторяющихся правил, чей срок наступит до `until`. */
  function fire(until: number): void {
    for (const [id, rule] of rules) {
      while (rule.interval && rule.state === 'active' && rule.due! <= until) {
        const busy = tables._scheduled!.some((run) => run.scheduleId === id && ['pending', 'running'].includes(run.state));
        if (!busy) enqueue(rule.handler, rule.args, { scheduleId: id, actor: rule.actor, by: rule.by, runAt: rule.due! });
        rule.due! += rule.interval;
        if (!busy) break; // следующий срок после того, как выполнится этот
      }
    }
  }

  /** Выполняет один обработчик, если его срок наступит до `until`, и переводит на этот срок часы. */
  async function next(until = Date.now()): Promise<boolean> {
    fire(until);
    const [id, current] = queue()[0] ?? [];
    if (!id || !current || current.readyAt > until) return false;
    vi.setSystemTime(Math.max(Date.now(), current.readyAt));
    const row = runOf(id);
    const startedAt = (current.startedAt ??= Date.now());
    if (Date.now() >= startedAt + RUN_MS) {
      finish(id, { state: 'failed', errorCode: 'timeout', error: 'Задание не уложилось в срок' });
      return true;
    }
    patch('_scheduled', id, { state: 'running', phase: 'running', startedAt });
    const fn = functions[row.fn]!;
    const handler = current.step === null ? { type: fn.type!, handler: fn.handler } : fn.steps![current.step]!;
    const job = {
      id, scheduleId: row.scheduleId, step: current.step, stepId: `${id}-${current.hop}`, attempt: 1, scheduledAt: row.runAt, startedAt, deadline: startedAt + RUN_MS,
      next: (step: string, args: Record<string, unknown>, options?: Options) => new Next(step, args, options?.delay ?? 0),
      call: ({ fn: target, service }: { fn: string; service?: string }, args: Record<string, unknown>, options?: Options) => new Call(target, args, options?.delay ?? 0, service),
    };
    const actor = actorOf(row);
    try {
      const outcome = await execute(row.fn, handler, current.args, actor, true, job);
      if (outcome instanceof Next) for (const [field, call] of Object.entries(outcome.args)) if (call instanceof Call && call.service) outcome.args[field] = await deferred(call);
      if (work.has(id)) apply(id, work.get(id)!, outcome); // запуск могли отменить, пока он работал
    } catch (e) {
      if (work.has(id)) finish(id, { state: 'failed', error: String(e), errorCode: (e as { code?: string }).code ?? 'job_failed' });
    }
    return true;
  }

  /** Кто вызывал функции: по нему задание узнаёт роль и аудитории своего сотрудника. */
  const people = new Map<string, Person>();
  for (const cron of crons) if (cron.interval) addRule(cron, null);

  return {
    db,
    next,
    /** Вызов с экрана от имени сотрудника. */
    call: (name: string, args: unknown, person: Person) => {
      people.set(person.id, person);
      return run(name, args, { role: 'user', audiences: [], via: null, ...person } as Person);
    },
    rows: (table: string) => tables[table]!.map((row) => ({ ...row })),
    /** Начатые и ожидающие запуски по порядку. */
    pending: () => queue().map(([id]) => runOf(id).fn as string),
    /** Проходит столько миллисекунд: задания выполняются в свой срок. */
    async pass(ms: number) {
      const until = Date.now() + ms;
      let jobs = 0;
      while (await next(until)) if (++jobs > 1000) throw new Error('задания не заканчиваются');
      vi.setSystemTime(until);
    },
    /** Платформа оборвала ближайший запуск: например, перезапустилась посреди шага. */
    interrupt: () => finish(queue()[0]![0], { state: 'failed', errorCode: 'interrupted', error: 'Прервано перезапуском платформы' }),
  };
}
