import { describe, expect, test } from 'vitest';
import fixture from '../contract/cron.json' with { type: 'json' };
import { cronProblem } from '../src/cron.ts';

describe('cron.json: тот же диалект, что у платформы', () => {
  test.each(fixture.valid)('принимает «%s»', (spec) => {
    expect(cronProblem(spec)).toBeNull();
  });
  test.each(fixture.invalid)('отклоняет «%s»', (spec) => {
    expect(cronProblem(spec)).not.toBeNull();
  });
});

test('отказ называет поле и что в нём можно', () => {
  expect(cronProblem('60 * * * *')).toBe('поле «60» (минута): можно от 0 до 59');
  expect(cronProblem('0 9 * * fri-mon')).toBe('поле «fri-mon» (день недели): в диапазоне «fri-mon» начало больше конца');
  expect(cronProblem('*/5/2 * * * *')).toBe('поле «*/5/2» (минута): не разобрать «*/5/2», диапазон пишется 1-5, шаг */15');
  expect(cronProblem('15 9 * *')).toBe('нужны пять полей в UTC: минута, час, день месяца, месяц и день недели');
  expect(cronProblem('@daily')).toBe('нужны пять полей в UTC: минута, час, день месяца, месяц и день недели, без сокращений вроде @daily и без часового пояса');
  expect(cronProblem('0 0 30 2 *')).toBe('такого дня нет, расписание никогда не сработает');
});
