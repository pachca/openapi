// Часы снимка (`time` в preview.ts): на странице стоит заданное время сегодняшнего дня, дальше часы идут.
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { shiftClock } from "../src/preview/clock.ts";

const run = (times: Record<string, string>, cookie: string, code: string) =>
  runInNewContext(`(${shiftClock.toString()})(${JSON.stringify(times)}, "pachca-preview-shot");\n${code}`, {
    document: { cookie },
    location: { port: "4100" },
  });
const at = `const d = new Date(), n = new Date(Date.now()); [d.getHours(), d.getMinutes(), n.getHours(), n.getMinutes(), d instanceof Date, new Date(0).getTime(), typeof Date()]`;

test("время снимка важнее общего, без cookie и у чужого порта действует общее", () => {
  const times = { "": "09:05", evening: "21:40" };
  expect(run(times, "a=1; pachca-preview-shot-4100=evening", at)).toEqual([21, 40, 21, 40, true, 0, "string"]);
  expect(run(times, "", at).slice(0, 2)).toEqual([9, 5]);
  expect(run(times, "pachca-preview-shot-4200=evening", at).slice(0, 2)).toEqual([9, 5]);
});

test("день остаётся сегодняшним, без времени часы не трогаются", () => {
  const today = new Date();
  expect(run({ "": "23:59" }, "", "new Date().getDate()")).toBe(today.getDate());
  expect(Math.abs((run({ evening: "21:40" }, "", "Date.now()") as number) - Date.now())).toBeLessThan(5000);
});
