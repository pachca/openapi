// Хэш фикстур контракта: sha256 по файлам *.json этой папки в порядке имён (имя, \0, содержимое, \0). Платформа отдаёт хэш
// контракта, на котором проверена, в GET /_info, и CI SDK не публикует выпуск с другим контрактом. Тот же расчёт в Go у
// платформы (contract.SDKContractHash).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

export function contractHash(dir = here) {
  const h = createHash('sha256');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    h.update(`${name}\0`).update(readFileSync(join(dir, name))).update('\0');
  }
  return h.digest('hex');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(contractHash());
