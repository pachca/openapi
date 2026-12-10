/** Камера и микрофон страницы. Другие устройства браузера приложению не отдаются. */
export const DEVICE_NAMES = ["camera", "microphone"] as const;
export type DeviceName = (typeof DEVICE_NAMES)[number];

/** Объявление `device.ts`: какие устройства страница может запросить у человека. */
export interface Device {
  readonly names: readonly DeviceName[];
}

/**
 * Камера и микрофон страницы. Пишется в `device.ts` в корне приложения:
 * `export default defineDevice({ camera: true, microphone: true })`.
 * Человек видит это на экране согласия, хост открывает устройства только такому приложению.
 * Звонок по WebRTC этим не открывается: `RTCPeerConnection` по-прежнему бросает `NotAllowedError`.
 */
export function defineDevice(d: { camera?: boolean; microphone?: boolean }): Device {
  return { names: DEVICE_NAMES.filter((name) => d[name] === true) };
}

/** Имена из `device.ts` или `app.json`. Пустой список и чужое имя это ошибка сборки. */
export function deviceProblems(list: readonly string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of list ?? []) {
    const shown = String(raw).trim();
    if (shown.toLowerCase() !== "camera" && shown.toLowerCase() !== "microphone") {
      out.push(`device.ts: "${shown}": нужно camera или microphone`);
    }
  }
  return out;
}
