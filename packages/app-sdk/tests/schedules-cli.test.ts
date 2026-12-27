import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { DEFAULT_API } from '../src/cli/api.ts';
import { main } from '../src/cli/main.ts';
import { saveState } from '../src/cli/state.ts';
import { durationText } from '../src/cli/text.ts';
import { fakeIo, pachcaCli } from './io.ts';

const APP = 'bcdefa123456';
const NOW = Date.UTC(2026, 11, 27, 6, 3, 0);
const at = (h: number, m: number, s = 0, ms = 0) => Date.UTC(2026, 11, 27, h, m, s, ms);

beforeAll(() => {
  vi.stubEnv('TZ', 'UTC');
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const rule = (over: object) => ({
  app_id: APP, app_name: 'Отчёты', description: null, as: 'bot', user_id: null, state: 'active', at: null, delay: null, interval: null, cron: null,
  expires_at: null, next_at: null, scheduled_at: null, started_at: null, error: null, scopes: [], run: null, history: [], ...over,
});
const step = (over: object) => ({ step: null, fn: 'reports.build', type: 'action', state: 'success', attempt: 1, scheduled_at: at(6, 0), started_at: at(6, 0, 5), finished_at: at(6, 0, 7), error: null, ...over });

const DAILY = rule({
  id: '7', name: 'Сводка за день', fn: 'reports.build', cron: '0 6 * * *', next_at: at(6, 0) + 86_400_000,
  run: { id: '31', state: 'running', phase: 'waiting', step: 'save', scheduled_at: at(6, 0), started_at: at(6, 0, 5) },
  history: [
    { id: '30', state: 'skipped', scheduled_at: at(5, 0), started_at: null, error: 'Предыдущий запуск ещё не закончен', steps: [], calls: [] },
    {
      id: '29', state: 'success', scheduled_at: at(4, 0), started_at: at(4, 2, 5), error: null, result: { rows: 12 },
      steps: [step({ id: '1', scheduled_at: at(4, 0), started_at: at(4, 2, 5), finished_at: at(4, 2, 7) }), step({ id: '2', step: 'save', type: 'mutation', attempt: 2, scheduled_at: at(4, 2, 7), started_at: at(4, 2, 7), finished_at: at(4, 2, 7, 40) })],
      calls: [{ app_id: 'lzvwvexo2ccq', app_name: 'CRM', fn: 'orders.export', state: 'returned' }],
    },
  ],
});
const PERSONAL = rule({
  id: '8', name: 'Напоминание Ирины', fn: 'tasks.remind', as: 'user', user_id: '88', interval: 5_400_000, state: 'consent_required',
  history: [{ id: '40', state: 'failed', scheduled_at: at(3, 0), started_at: at(3, 0), error: null, steps: [step({ id: '3', fn: 'tasks.remind', state: 'failed', scheduled_at: at(3, 0), started_at: at(3, 0), finished_at: at(3, 0, 1), error: null })], calls: [] }],
});

async function run(list: object[], ...argv: string[]) {
  const f = fakeIo({ exec: pachcaCli({ [`/apps/${APP}/schedules`]: list }) });
  saveState(f.dir, DEFAULT_API, 'production', APP, 2);
  return { code: await main(['schedules', ...argv], f.io), out: f.out(), err: f.err() };
}

test('правило, текущий запуск, шаги, задержка, вызванное задание и причина пропуска', async () => {
  const { code, out } = await run([DAILY]);
  expect(code).toBe(0);
  expect(out).toBe(`Сводка за день reports.build, id 7
  состояние   активно
  исполнитель бот приложения
  правило     cron 0 6 * * *, время в UTC
  следующий   28.12.2026, 06:00:00
  сейчас      ждёт срока шага или вложенного задания, шаг save, срок 27.12.2026, 06:00:00, начат 27.12.2026, 06:00:05, задержка 5 с
  запуски     2
    ! пропущен: Предыдущий запуск ещё не закончен, срок 27.12.2026, 05:00:00
    ✔ успешно, срок 27.12.2026, 04:00:00, начат 27.12.2026, 04:02:05, задержка 2 мин 5 с
        начало (action): успешно, срок 27.12.2026, 04:00:00, начат 27.12.2026, 04:02:05, задержка 2 мин 5 с, за 2 с
        шаг save (mutation): успешно, срок 27.12.2026, 04:02:07, начат 27.12.2026, 04:02:07, без задержки, за 40 мс, попытка 2
        вызвано CRM: orders.export, закончено
        результат {"rows":12}
`);
});

test('чужое личное расписание: видно, что запуск не удался, а почему, видит его сотрудник', async () => {
  const { out } = await run([PERSONAL]);
  expect(out).toContain('исполнитель сотрудник 88\n');
  expect(out).toContain('правило     каждые 1 ч 30 мин\n');
  expect(out).toContain('состояние   ждёт согласия сотрудника на права\n');
  expect(out).toContain('✖ ошибка: подробности видит сотрудник, которому принадлежит расписание, срок');
  expect(out).not.toContain('результат');
});

test('срок прошёл, а запуск не начался: сколько он уже ждёт', async () => {
  const late = rule({ id: '9', name: 'Рассылка', fn: 'mail.send', at: at(6, 0), run: { id: '50', state: 'pending', phase: 'ready', step: null, scheduled_at: at(6, 0), started_at: null } });
  const { out } = await run([late]);
  expect(out).toContain('сейчас      ждёт места в очереди, срок 27.12.2026, 06:00:00, ждёт уже 3 мин\n');
  expect(out).toContain('запуски     ещё не было\n');
});

test('-n показывает последние запуски, --json отдаёт все поля и задержки в миллисекундах', async () => {
  const { out } = await run([DAILY], '-n', '1');
  expect(out).toContain('запуски     последние 1 из 2\n');
  expect(out).not.toContain('CRM');
  const json = JSON.parse((await run([DAILY, PERSONAL], '--json')).out);
  expect(json).toHaveLength(2);
  expect(json[0]).toMatchObject({ id: '7', cron: '0 6 * * *', delay_ms: null, run: { phase: 'waiting', delay_ms: 5_000 } });
  expect(json[0].history.map((r: { delay_ms: number | null }) => r.delay_ms)).toEqual([null, 125_000]);
  expect(json[0].history[1].steps.map((s: { delay_ms: number }) => s.delay_ms)).toEqual([125_000, 0]);
  expect((await run([DAILY], '--json', '-n', '3')).code).toBe(2);
  expect((await run([DAILY], '-n', '0')).code).toBe(2);
});

test('расписаний нет: в stdout пусто, в --json пустой список', async () => {
  const text = await run([]);
  expect([text.code, text.out, text.err]).toEqual([0, '', '  Расписаний нет\n']);
  expect((await run([], '--json')).out).toBe('[]\n');
});

test('длительность двумя старшими единицами', () => {
  expect([0, 40, 5_000, 125_000, 7_500_000, 3_600_000, 90_000_000].map(durationText)).toEqual(['0 мс', '40 мс', '5 с', '2 мин 5 с', '2 ч 5 мин', '1 ч', '1 дн 1 ч']);
});
