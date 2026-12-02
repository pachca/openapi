/**
 * CSP документа приложения в `preview`. Повторяет CSP приложения на платформе (appCSP платформы): скрипты только свои,
 * стили, картинки, шрифты, медиа и сеть свои и с хостов `manifest.browser`, воркеры свои и из blob:, фреймы, плагины, формы
 * и `<base>` запрещены. Отличия: `frame-ancestors 'self'`, чтобы стенд `/_pachca/stand/` показал приложение во фрейме, и
 * нет `report-uri`: нарушения слушает подменный window.pachca (`securitypolicyviolation`).
 */
export function appCsp(browserHosts: readonly string[]): string {
  const ext = browserHosts.map((h) => ` https://${h}`).join('');
  return (
    `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'${ext}; img-src 'self' data: blob:${ext}` +
    `; font-src 'self' data:${ext}; media-src 'self' blob:${ext}; connect-src 'self'${ext}` +
    "; worker-src 'self' blob:; frame-src 'none'; child-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; " +
    "frame-ancestors 'self'"
  );
}

/** Остальные заголовки документа приложения на платформе, которые меняют поведение страницы. */
export const APP_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/** CSP стенда: свои скрипты и стили, во фреймах только свой origin. */
export const STAND_CSP = "default-src 'self'; frame-src 'self'";
