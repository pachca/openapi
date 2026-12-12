// Кнопки Пачки «⋯ ✕» поверх правого верхнего угла приложения. Веб рисует их над фреймом и передаёт их место параметром
// `controls=сверху,справа,ширина,высота` в CSS px. Мобильные приложения Пачки кнопок поверх приложения не рисуют и параметра
// не передают. Набор компонентов (`@pachca/app-react/ui`) по этим числам оставляет угол свободным, своей вёрстке они даны
// переменными `--pachca-controls-top`, `-right`, `-width`, `-height` на `<html>`.

export interface HostControls {
  top: number;
  right: number;
  width: number;
  height: number;
}

/** Место кнопок в Пачке на компьютере, сайдбар и основное окно одинаково. */
export const DESKTOP_CONTROLS: HostControls = { top: 12, right: 20, width: 84, height: 36 };

export const controlsParam = (c: HostControls): string => `${c.top},${c.right},${c.width},${c.height}`;

/** Четыре неотрицательных числа через запятую, не больше 400 px каждое. Иначе `null`: угол не занят. */
export function parseControls(value: string | null | undefined): HostControls | null {
  if (!value) return null;
  const parts = value.split(',');
  if (parts.length !== 4) return null;
  const n = parts.map((p) => (p.trim() === '' ? NaN : Number(p)));
  if (n.some((v) => !Number.isFinite(v) || v < 0 || v > 400)) return null;
  const [top, right, width, height] = n as [number, number, number, number];
  return width > 0 && height > 0 ? { top, right, width, height } : null;
}
