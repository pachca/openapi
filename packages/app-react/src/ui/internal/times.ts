// Время здесь строка HH:MM

const two = (n: number) => String(n).padStart(2, "0");

export const isTime = (text: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

export const fromMinutes = (minutes: number): string => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;

/** Времена списка через шаг, внутри пределов. */
export function timesOf(step: number, min: string | undefined, max: string | undefined): string[] {
  const all: string[] = [];
  for (let at = 0; at < 24 * 60; at += step) all.push(fromMinutes(at));
  return all.filter((time) => !(min && time < min) && !(max && time > max));
}

/** Двоеточие ставится само, лишние символы пропускаются: «930» превращается в «09:30». */
export function maskTime(text: string): string {
  let out = "";
  for (const char of text) {
    if (/\d/.test(char)) {
      if (out.length === 0) out = char > "2" ? `0${char}:` : char;
      else if (out.length === 1) {
        if (out === "2" && char > "3") continue;
        out += `${char}:`;
      } else if (out.length === 3 ? char <= "5" : out.length === 4) out += char;
    } else if (/[:.,\- ]/.test(char) && out.length === 1) out = `0${out}:`;
  }
  return out;
}

/** Дописать время: «1» это 01:00, «10:3» это 10:30. */
export function completeTime(text: string): string | undefined {
  const [hours = "", minutes = ""] = text.trim().split(":");
  if (!/^\d{1,2}$/.test(hours) || !/^\d{0,2}$/.test(minutes)) return undefined;
  const time = `${hours.padStart(2, "0")}:${minutes.padEnd(2, "0")}`;
  return isTime(time) ? time : undefined;
}
