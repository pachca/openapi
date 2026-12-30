import { createFunctions, defineSchema, err, ok, type AppFailure, type Result } from '../../src/server.ts';
const { query } = createFunctions<ReturnType<typeof defineSchema>>();
const base = { docs: 'Результат', args: {} };
// @ts-expect-error Ответ обработчика без returns не может быть any.
query({ ...base, handler: async () => JSON.parse('1') });
// @ts-expect-error Внутри ok значение any тоже требует returns.
query({ ...base, handler: async () => ok(JSON.parse('1')) });
// @ts-expect-error Функция должна вернуть Result.
query({ ...base, handler: async () => 1 });
// @ts-expect-error Префикс platform_ зарезервирован.
err({ code: 'platform_consent_required', message: 'Нужно согласие' });
const refused: Result<never, AppFailure<'already_taken'>> = err({ code: 'already_taken', message: 'Уже занято' });
query({ ...base, handler: async () => Math.random() ? ok(1) : refused });

import { v, http, type JobCtx } from '../../src/server.ts';
import type { PachcaFileMethods } from '../../src/pachca.ts';
const saved = v.object({ id: v.file(), name: v.string(), size: v.number(), contentType: v.string() });
const uploaded = v.object({ key: v.string(), name: v.string(), size: v.number(), fileType: v.string() });
const steps = {
  receive: { answer: v.result(v.fetchResponse()) },
  saved: { file: v.result(saved) },
  uploaded: { file: v.result(uploaded) },
  plain: { file: saved },
  value: { count: v.result(v.number()) },
};
declare const job: JobCtx<typeof steps, never, 'api.example.com'>;
declare const files: PachcaFileMethods;
job.next('saved', { file: job.call(files.saveFile, { id: 1 }) });
job.next('uploaded', { file: job.call(files.uploadFile, 'uuid') });
job.next('receive', { answer: job.call(http.fetch, { url: 'https://api.example.com' }) });
job.next('value', { count: ok(1) });
job.next('value', { count: err({ code: 'unavailable', message: 'Отказ' }) });
// @ts-expect-error Результат вызова требует поля v.result даже при совпадающем типе файла.
job.next('plain', { file: job.call(files.saveFile, { id: 1 }) });
// @ts-expect-error Результат uploadFile отличается от saveFile.
job.next('saved', { file: job.call(files.uploadFile, 'uuid') });
// @ts-expect-error В аргументе отложенного uploadFile допустим только uuid.
job.call(files.uploadFile, { data: 'hello', name: 'hello.txt' });
// @ts-expect-error У v.result даже заранее известный успех передают через ok.
job.next('value', { count: 1 });
