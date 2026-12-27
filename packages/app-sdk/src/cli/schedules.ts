// `pachca-app schedules`: правила приложения, что с ними сейчас, задержки, пропуски и шаги последних запусков. Видимость решает
// Пачка: у чужого личного расписания ошибок и результатов нет, причина пропуска видна всегда.
import type { AppScheduleCallState, AppScheduleRunPhase, AppScheduleRunState, AppScheduleState, AppScheduleStepState, AppScheduleStepType } from '../generated/pachca.js';
import { call, type Api } from './api.js';
import { colors, type Io } from './io.js';
import { appOf } from './state.js';
import { durationText } from './text.js';

interface Times {
  scheduled_at: number | null;
  started_at: number | null;
}
interface Step extends Times {
  step: string | null;
  type: AppScheduleStepType;
  state: AppScheduleStepState;
  attempt: number;
  finished_at: number | null;
  error: string | null;
}
interface Run extends Times {
  state: AppScheduleRunState;
  error: string | null;
  result?: unknown;
  steps: Step[];
  calls: { app_name: string | null; fn: string; state: AppScheduleCallState }[];
}
/** Расписание из `GET /apps/{id}/schedules`. Поля как в ответе API, в snake_case: сгенерированный `AppSchedule` в camelCase. */
interface Schedule extends Times {
  id: string;
  name: string;
  fn: string;
  as: 'user' | 'bot';
  user_id: string | null;
  state: AppScheduleState;
  at: number | null;
  delay: number | null;
  interval: number | null;
  cron: string | null;
  next_at: number | null;
  run: (Times & { state: AppScheduleRunState; phase: AppScheduleRunPhase | null; step: string | null }) | null;
  history: Run[];
}

const STATE: Record<AppScheduleState, string> = {
  active: 'активно', paused: 'приостановлено', consent_required: 'ждёт согласия сотрудника на права', done: 'завершено', canceled: 'отменено',
};
const RUN: Record<AppScheduleRunState, string> = {
  pending: 'ждёт начала', running: 'выполняется', success: 'успешно', failed: 'ошибка', canceled: 'отменён', skipped: 'пропущен',
};
const PHASE: Record<AppScheduleRunPhase, string> = { running: 'выполняется', ready: 'ждёт места в очереди', waiting: 'ждёт срока шага или вложенного задания' };
const STEP: Record<AppScheduleStepState, string> = {
  ready: 'ждёт срока или места в очереди', waiting: 'ждёт вложенного задания', running: 'выполняется', success: 'успешно', failed: 'ошибка', canceled: 'отменён',
};
const CALL: Record<AppScheduleCallState, string> = { pending: 'ещё не передано', delivered: 'выполняется', returned: 'закончено', canceled: 'отменено' };

/** Насколько позже срока запуск начался. */
const delayOf = ({ scheduled_at: plan, started_at: fact }: Times) => (plan === null || fact === null ? null : Math.max(0, fact - plan));
const timing = <T extends Times>(row: T) => ({ ...row, delay_ms: delayOf(row) });
const clock = (ms: number) => new Date(ms).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'medium' });
/** Длиннее в терминале результат не нужен, целиком он есть в `--json`. */
const RESULT_MAX = 200;

function ruleText(s: Schedule): string {
  if (s.cron !== null) return `cron ${s.cron}, время в UTC`;
  if (s.interval !== null) return `каждые ${durationText(s.interval)}`;
  if (s.at !== null) return `один раз, ${clock(s.at)}`;
  return s.delay === null ? 'один раз' : `один раз, через ${durationText(s.delay)} после создания`;
}

/** План и факт начала. Срок прошёл, а запуск не начался: видно, сколько он уже ждёт. */
function timesText(t: Times, now?: number): string {
  if (t.scheduled_at === null) return t.started_at === null ? '' : `начат ${clock(t.started_at)}`;
  const plan = `срок ${clock(t.scheduled_at)}`;
  const delay = delayOf(t);
  if (delay !== null) return `${plan}, начат ${clock(t.started_at!)}, ${delay ? `задержка ${durationText(delay)}` : 'без задержки'}`;
  return now !== undefined && now > t.scheduled_at ? `${plan}, ждёт уже ${durationText(now - t.scheduled_at)}` : plan;
}

/** Ошибка или то, что её текст видит только владелец личного расписания. */
const errorText = (s: Schedule, error: string | null) => error ?? (s.as === 'user' ? 'подробности видит сотрудник, которому принадлежит расписание' : 'без подробностей');

function show(io: Io, s: Schedule, last: number, now: number): void {
  const c = colors(io, io.outTty);
  const line = (label: string, text: string) => io.out(`  ${c.dim(label.padEnd(12))}${text}\n`);
  io.out(`${c.bold(s.name)} ${c.dim(`${s.fn}, id ${s.id}`)}\n`);
  line('состояние', STATE[s.state]);
  line('исполнитель', s.as === 'bot' ? 'бот приложения' : `сотрудник ${s.user_id}`);
  line('правило', ruleText(s));
  line('следующий', s.next_at === null ? 'не запланирован' : clock(s.next_at));
  if (s.run) {
    const { run } = s;
    line('сейчас', [run.phase ? PHASE[run.phase] : RUN[run.state], run.step && `шаг ${run.step}`, timesText(run, now)].filter(Boolean).join(', '));
  }
  const runs = s.history.slice(0, last);
  if (!runs.length) return line('запуски', 'ещё не было');
  line('запуски', s.history.length > runs.length ? `последние ${runs.length} из ${s.history.length}` : String(runs.length));
  for (const r of runs) {
    const sign = r.state === 'success' ? c.green('✔') : r.state === 'failed' ? c.red('✖') : r.state === 'skipped' ? c.cyan('!') : c.dim('·');
    const why = r.state === 'failed' ? `: ${errorText(s, r.error)}` : r.error ? `: ${r.error}` : '';
    io.out(`    ${sign} ${RUN[r.state]}${why}, ${timesText(r)}\n`);
    for (const x of r.steps) {
      const took = x.started_at !== null && x.finished_at !== null ? `за ${durationText(x.finished_at - x.started_at)}` : '';
      const failed = x.state === 'failed' ? `: ${errorText(s, x.error)}` : '';
      const details = [timesText(x), took, x.attempt > 1 && `попытка ${x.attempt}`].filter(Boolean).join(', ');
      io.out(`        ${x.step ? `шаг ${x.step}` : 'начало'} ${c.dim(`(${x.type})`)}: ${STEP[x.state]}${failed}${details && `, ${details}`}\n`);
    }
    for (const x of r.calls) io.out(`        вызвано ${x.app_name ? `${x.app_name}: ` : ''}${x.fn}, ${CALL[x.state]}\n`);
    if (r.result !== undefined) {
      const text = JSON.stringify(r.result);
      io.out(`        результат ${text.length > RESULT_MAX ? `${text.slice(0, RESULT_MAX)}…` : text}\n`);
    }
  }
}

export async function schedules(io: Io, a: Api, t: { mode: string; app?: string }, opts: { n: number; json: boolean }): Promise<void> {
  const app = appOf(io.cwd, a, t);
  const list = await call<Schedule[]>(io, a, 'GET', `/apps/${encodeURIComponent(app)}/schedules`);
  if (opts.json) {
    const rows = list.map((s) => ({ ...timing(s), run: s.run && timing(s.run), history: s.history.map((r) => ({ ...timing(r), steps: r.steps.map(timing) })) }));
    io.out(`${JSON.stringify(rows, null, 2)}\n`);
    return;
  }
  if (!list.length) io.err('  Расписаний нет\n');
  const now = Date.now();
  list.forEach((s, i) => {
    if (i) io.out('\n');
    show(io, s, opts.n, now);
  });
}
