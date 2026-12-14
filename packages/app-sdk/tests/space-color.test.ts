import assert from "node:assert/strict";
import { test } from "vitest";
import { readFileSync } from "node:fs";
import {
  DEFAULT_SPACE_COLOR,
  gamutMapChroma,
  LAYER_ORDER,
  parseSpaceColor,
  spaceColorCss,
  spaceColorInputs,
  type SpaceColor,
  type SpaceColorInputs,
} from "../src/preview/space-color.js";

type Case = { name: string; color: SpaceColor | null; inputs: SpaceColorInputs | null; css: string };
const fixture = JSON.parse(readFileSync(new URL("../contract/space-color/cases.json", import.meta.url), "utf8")) as { cases: Case[] };

test("цвет пространства: входы и css совпадают с space-color/cases.json", () => {
  for (const c of fixture.cases) {
    assert.deepEqual(spaceColorInputs(c.color), c.inputs, c.name);
    assert.equal(spaceColorCss(c.color), c.css, c.name);
  }
});

test("цвет пространства: css это порядок слоёв и три числа в слое pachca, без экспоненты", () => {
  const num = String.raw`-?\d+(\.\d+)?`;
  const rule = new RegExp(
    `^@layer theme, base, pachca, components, utilities;@layer pachca\\{:root\\{--pui-space-primary-l:${num};--pui-space-primary-c:${num};--pui-space-primary-h:${num}\\}\\}$`,
  );
  for (const c of fixture.cases) if (c.css) assert.match(c.css, rule, c.name);
  assert.doesNotMatch(fixture.cases.map((c) => c.css).join(""), /\d[eE][+-]?\d/);
  // Порядок слоёв тот же, что в начале ui.css
  const tokens = readFileSync(new URL("../../app-react/src/ui/css/00-tokens.css", import.meta.url), "utf8");
  assert.ok(tokens.includes(`\n${LAYER_ORDER}\n`), "порядок слоёв не совпадает с 00-tokens.css");
});

test("цвет пространства: входы в своих пределах на сетке значений ползунков", () => {
  for (let hue = -360; hue <= 720; hue += 37.5)
    for (const chroma of [0, 0.05, 0.12, 0.22, 0.37, 1])
      for (const lightness of [0, 0.1, 0.28, 0.5482, 0.75, 0.9, 1]) {
        const v = spaceColorInputs({ hue, chroma, lightness });
        assert.ok(v, `${hue} ${chroma} ${lightness}`);
        assert.ok(v.h >= 0 && v.h < 360 && v.l >= 0 && v.l <= 1 && v.c >= 0 && v.c <= 0.5);
        assert.doesNotMatch(spaceColorCss({ hue, chroma, lightness }), /\d[eE][+-]?\d/);
      }
});

test("цвет пространства: стандартные числа дают цвет, а не null", () => {
  // Стандартная схема значит «клиент ничего не передал»: Пачка красит эти же числа в схеме пространства иначе
  assert.deepEqual(spaceColorInputs(DEFAULT_SPACE_COLOR), { l: 0.5482, c: 0.250096923828125, h: 271 });
  assert.equal(spaceColorInputs(undefined), null);
  assert.equal(spaceColorInputs({ hue: Number.NaN, chroma: 0.2 }), null);
  assert.equal(spaceColorInputs({ hue: 10, chroma: Number.POSITIVE_INFINITY }), null);
  assert.equal(spaceColorInputs({ hue: 10, chroma: 0.2, lightness: "0.5" as never }), null);
  assert.equal(spaceColorInputs({ hue: 10, chroma: 0.2, lightness: undefined })?.l, 0.5482);
});

test("цвет пространства: насыщенность в sRGB как в самой Пачке, числа без округления", () => {
  assert.equal(gamutMapChroma(0.5, 0.05, 200), 0.05);
  assert.ok(gamutMapChroma(0.9, 0.3, 264) < 0.1);
  const color = { hue: 264.05213377, chroma: 0.1733912, lightness: 0.45231187 };
  const c = gamutMapChroma(color.lightness, Math.min(color.chroma * 1.15, 0.5), color.hue);
  assert.deepEqual(spaceColorInputs(color), { l: color.lightness, c, h: color.hue });
  for (const k of fixture.cases) {
    if (!k.inputs) continue;
    const written = Object.fromEntries([...k.css.matchAll(/--pui-space-primary-([lch]):([^;}]+)/g)].map((m) => [m[1]!, Number(m[2])]));
    assert.deepEqual(written, k.inputs, k.name);
  }
});

test("space_color: три конечных числа через запятую как есть, нормализует spaceColorInputs", () => {
  assert.deepEqual(parseSpaceColor("271,0.22,0.5482"), { hue: 271, chroma: 0.22, lightness: 0.5482 });
  assert.deepEqual(parseSpaceColor(" 155 , 0.15 , 0.56 "), { hue: 155, chroma: 0.15, lightness: 0.56 });
  // Сырые числа хоста: оттенок вне круга, насыщенность выше ползунка, запись с экспонентой
  assert.deepEqual(parseSpaceColor("371.5,1.5,1"), { hue: 371.5, chroma: 1.5, lightness: 1 });
  assert.deepEqual(parseSpaceColor("-30,-0.1,-0.2"), { hue: -30, chroma: -0.1, lightness: -0.2 });
  assert.deepEqual(parseSpaceColor("89.8,1.944311445975392e-8,0.6"), { hue: 89.8, chroma: 1.944311445975392e-8, lightness: 0.6 });
  assert.equal(spaceColorCss(parseSpaceColor("371.5,0.15,0.6")), spaceColorCss({ hue: 11.5, chroma: 0.15, lightness: 0.6 }));
  for (const bad of ["", "155,0.15", "155,0.15,0.56,1", "abc", "155,NaN,0.56", "155,Infinity,0.5", "1e400,0.1,0.5", "155°,0.15,0.56", "155;0.15;0.56"])
    assert.equal(parseSpaceColor(bad), null, bad);
});
