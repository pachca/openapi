/** Камера, микрофон и геолокация страницы. Другие устройства браузера приложению не отдаются. */
export const DEVICE_NAMES = ["camera", "geolocation", "microphone"] as const;
export type DeviceName = (typeof DEVICE_NAMES)[number];

/** Объявление `device.ts`: какие устройства страница может запросить у человека. */
export interface Device {
  readonly names: readonly DeviceName[];
}

/**
 * Камера, микрофон и геолокация страницы. Пишется в `device.ts` в корне приложения:
 * `export default defineDevice({ camera: true, geolocation: true })`.
 * Необъявленное устройство приложение не получает. Объявленное Пачка спрашивает у сотрудника, когда приложение впервые
 * его просит. В вебе и на компьютере снимает сама Пачка, а `sdk.js` подменяет `getUserMedia`: расширенные ограничения
 * (`zoom`, `torch`) с `exact` бросают `OverconstrainedError`. Отключённое устройство завершает трек событием `ended`.
 * Звонок по WebRTC этим не открывается: `RTCPeerConnection` по-прежнему бросает `NotAllowedError`.
 */
export function defineDevice(d: { camera?: boolean; geolocation?: boolean; microphone?: boolean }): Device {
  return { names: DEVICE_NAMES.filter((name) => d[name] === true) };
}

/** Имена из `device.ts` или `app.json`. Пустой список и чужое имя это ошибка сборки. */
export function deviceProblems(list: readonly string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of list ?? []) {
    const shown = String(raw).trim();
    const known = shown.toLowerCase();
    if (known !== "camera" && known !== "geolocation" && known !== "microphone") {
      out.push(`device.ts: "${shown}": нужно camera, geolocation или microphone`);
    }
  }
  return out;
}
