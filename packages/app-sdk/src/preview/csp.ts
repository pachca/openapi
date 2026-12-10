/**
 * CSP документа приложения в `preview`. Повторяет CSP приложения на платформе (appCSP платформы): скрипты только свои,
 * стили, картинки, шрифты, медиа и сеть свои и с хостов `browser.ts`, воркеры свои и из blob:, фреймы, плагины, формы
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

// Тот же список, что permissionsPolicy платформы: камера, микрофон и геолокация закрыты, пока device.ts их не объявил.
const PERMISSIONS_CLOSED =
  'accelerometer=(), ambient-light-sensor=(), autoplay=(self), bluetooth=(), browsing-topics=(), camera=(), clipboard-read=(), display-capture=(), encrypted-media=(), geolocation=(), gyroscope=(), hid=(), identity-credentials-get=(), idle-detection=(), local-fonts=(), magnetometer=(), microphone=(), midi=(), otp-credentials=(), payment=(), publickey-credentials-create=(), publickey-credentials-get=(), screen-wake-lock=(), serial=(), usb=(), web-share=(), xr-spatial-tracking=()';

const DEVICE_ORDER = ['camera', 'geolocation', 'microphone'] as const;

/** Permissions-Policy документа: объявленное устройство получает (self), остальные пустой список. */
export function permissionsPolicy(devices: readonly string[]): string {
  const allow = (name: string) => (devices.includes(name) ? '(self)' : '()');
  return PERMISSIONS_CLOSED.replace('camera=()', `camera=${allow('camera')}`)
    .replace('geolocation=()', `geolocation=${allow('geolocation')}`)
    .replace('microphone=()', `microphone=${allow('microphone')}`);
}

/** Атрибут allow фрейма: camera, geolocation, microphone, только объявленные. */
export function deviceAllow(devices: readonly string[]): string {
  return DEVICE_ORDER.filter((name) => devices.includes(name)).join('; ');
}

/** CSP стенда: свои скрипты и стили, во фреймах только свой origin. */
export const STAND_CSP = "default-src 'self'; frame-src 'self'";
