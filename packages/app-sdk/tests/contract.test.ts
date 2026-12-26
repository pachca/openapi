import { expect, test } from 'vitest';
import fetchFixture from '../contract/fetch.json' with { type: 'json' };
import { anyApi, jobsApi } from '../src/api.ts';
import { AppError, PachcaError } from '../src/server.ts';
import { errors, refs, same } from './contract.ts';

test('имя функции в ссылке и встроенные функции заданий (refs.json)', () => {
  for (const r of refs.refs) {
    const ref = r.path.reduce((o: any, p) => o[p], anyApi) as { _name: string };
    same('refs.json', `api.${r.path.join('.')}._name`, ref._name, r.name);
  }
  same('refs.json', 'jobsApi.get._name', jobsApi.get._name, '_jobs.get');
  same('refs.json', 'jobsApi.cancel._name', jobsApi.cancel._name, '_jobs.cancel');
  // Встроенные только у заданий: файлы загружает функция приложения, видимая в правах
  same('refs.json', 'встроенные функции', Object.keys(refs.builtins).sort(), [jobsApi.cancel._name, jobsApi.get._name].sort());
});

test('AppError без кода это app_error со статусом из errors.json, статус только 4xx', () => {
  const e = new AppError('нельзя');
  same('errors.json', 'код AppError по умолчанию', e.code, 'app_error');
  same('errors.json', 'статус AppError по умолчанию', e.status, errors.function.app_error);
  same('errors.json', 'признак isAppError', e.isAppError, true);
  const taken = new AppError('занято', { code: 'taken', status: 409 });
  same('errors.json', 'AppError с кодом', [taken.code, taken.status], ['taken', 409]);
  same('errors.json', 'статус вне 4xx', new AppError('x', { status: 500 }).status, 400);
});

test('PachcaError: ответ Пачки с ошибкой, отказ до запроса это Error с code', () => {
  const own = new PachcaError(404, 'not_found', 'нет', null);
  same('errors.json', 'поля PachcaError', [own instanceof Error, own.name, own.status, own.code], [true, 'PachcaError', 404, 'not_found']);
  const refusal = Object.assign(new Error('нет скоупа'), { code: 'scope_missing' });
  same('errors.json', 'отказ до запроса это не PachcaError', refusal instanceof PachcaError, false);
});

test('fetch.json: метаданные и тела раскодируются в то, что описано рядом, предел тела 5 МиБ', () => {
  const decoded = (text: string) => JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as unknown;
  for (const x of fetchFixture.exchanges) {
    same('fetch.json', `${x.name}: x-fetch`, decoded(x.header), x.request);
    same('fetch.json', `${x.name}: x-fetch-result`, decoded(x.result), x.response);
    for (const header of [x.header, x.result]) expect(header, x.name).toMatch(/^[A-Za-z0-9_-]+$/);
    for (const body of [x.body, x.responseBody]) same('fetch.json', `${x.name}: тело в base64`, Buffer.from(body, 'base64').toString('base64'), body);
  }
  same('fetch.json', 'пределы', fetchFixture.limits, { request_bytes: 5 * 1024 * 1024, response_bytes: 5 * 1024 * 1024 });
});

test('fetch.json: отказы те же, что в errors.json', () => {
  const { _comment, ...codes } = errors.fetch;
  same('fetch.json', 'коды и статусы', Object.fromEntries(fetchFixture.refusals.map((r) => [r.code, r.status])), codes);
});
