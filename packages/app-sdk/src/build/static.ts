const STATIC_PATH = /^[A-Za-z0-9._@~-]+(\/[A-Za-z0-9._@~-]+)*$/;

/** Почему платформа не примет файл фронта с таким путём, или `null`. */
export function staticPathError(path: string): string | null {
  if (!STATIC_PATH.test(path)) return 'в имени файла и папки можно только латиницу, цифры и . _ - @ ~';
  if (path.includes('..')) return 'две точки подряд в пути платформа не принимает';
  if (path.startsWith('.')) return 'имя с точки в начале платформа не принимает';
  if (path.startsWith('_') || path.includes('/_')) return 'имена на _ заняты платформой';
  if (path === 'api' || path.startsWith('api/')) return 'адрес /api занят внешним API приложения';
  return null;
}

const SCRIPT_TYPE = /^(|module|importmap|speculationrules|(text|application)\/(x-)?(java|ecma)script)$/i;

/** Скрипты документа. Комментарий и элементы, внутри которых браузер скрипт не выполняет, съедаются целиком. */
const SCRIPT = /<!--[\s\S]*?-->|<(template|textarea|title|style|noscript|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>|<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

/** Есть ли в документе скрипт, который заблокирует CSP платформы: код внутри `<script>`. Блоки данных (JSON) не выполняются и разрешены. */
export function hasInlineScript(html: string): boolean {
  for (const [, , attrs = '', code = ''] of html.matchAll(SCRIPT)) {
    const type = /(?:^|\s)type\s*=\s*["']?([^"'\s>]*)/i.exec(attrs)?.[1] ?? '';
    if (!/(?:^|\s)src\s*=/i.test(attrs) && code.trim() && SCRIPT_TYPE.test(type)) return true;
  }
  return false;
}
