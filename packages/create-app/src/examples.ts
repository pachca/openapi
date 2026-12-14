import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Готовые приложения внутри пакета: сборка копирует их из `packages/app-tests/apps` (`scripts/copy-examples.mjs`). */
export const EXAMPLES_DIR = fileURLToPath(new URL('./examples', import.meta.url));

export interface Example {
  /** Имя для `--from`. */
  name: string;
  /** `<title>` его `index.html`. */
  title: string;
  /** Описание примера из `examples.json`. */
  description: string;
}

/** Все примеры по порядку списка `examples.json`. */
export function examples(): Example[] {
  let text: string;
  try {
    text = readFileSync(join(EXAMPLES_DIR, 'index.json'), 'utf8');
  } catch (e) {
    throw new Error(`в пакете @pachca/create-app нет списка примеров ${join(EXAMPLES_DIR, 'index.json')}: ${(e as Error).message}`, { cause: e });
  }
  return JSON.parse(text) as Example[];
}

/** Пример по имени из `--from`. Имя папки примера в репозитории, `docs-vacations`, тоже подходит. */
export function example(name: string): Example | undefined {
  const short = name.trim().replace(/^docs-/, '');
  return examples().find((e) => e.name === short);
}
