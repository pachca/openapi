import assert from "node:assert/strict";
import { test } from "vitest";
import { readFileSync } from "node:fs";
import {
  DEFAULT_SPACE_THEME,
  gamutMapChroma,
  primarySurfaceTintInfluence,
  spaceColorCss,
  spaceColorInputs,
  type SpaceColorInputs,
  type SpaceTheme,
} from "../contract/space-color/space-color.mjs";

type Case = { name: string; theme: SpaceTheme | null; inputs: SpaceColorInputs | null; css: string };
const fixture = JSON.parse(readFileSync(new URL("../contract/space-color/cases.json", import.meta.url), "utf8")) as { cases: Case[] };

test("цвет пространства: входы и css совпадают с space-color/cases.json", () => {
  for (const c of fixture.cases) {
    assert.deepEqual(spaceColorInputs(c.theme), c.inputs, c.name);
    assert.equal(spaceColorCss(c.theme), c.css, c.name);
  }
});

test("цвет пространства: css это одно правило :root без слоя, числа без экспоненты", () => {
  const num = String.raw`-?\d+(\.\d+)?`;
  const rule = new RegExp(
    `^:root\\{--pachca-space-l:${num};--pachca-space-c:${num};--pachca-space-h:${num};--pachca-space-tint:${num};--pachca-space-chroma:${num}\\}$`,
  );
  for (const c of fixture.cases) if (c.css) assert.match(c.css, rule, c.name);
  assert.doesNotMatch(fixture.cases.map((c) => c.css).join(""), /@layer|\d[eE][+-]?\d/);
});

test("цвет пространства: входы в своих пределах на сетке значений ползунков", () => {
  for (let hue = -360; hue <= 720; hue += 37.5)
    for (const chroma of [0, 0.05, 0.12, 0.22, 0.37, 1])
      for (const lightness of [0, 0.1, 0.28, 0.5482, 0.75, 0.9, 1]) {
        const v = spaceColorInputs({ hue, chroma, lightness });
        assert.ok(v, `${hue} ${chroma} ${lightness}`);
        assert.ok(v.h >= 0 && v.h < 360 && v.l >= 0 && v.l <= 1 && v.c >= 0 && v.c <= 0.5 && v.tint >= 0 && v.tint <= 1);
        assert.ok(v.chroma >= 0 && v.chroma <= 1);
        assert.doesNotMatch(spaceColorCss({ hue, chroma, lightness }), /\d[eE][+-]?\d/);
      }
});

test("цвет пространства: стандартные числа дают входы, а не null", () => {
  // Стандартная схема значит «клиент ничего не передал»: веб красит эти же числа в схеме пространства иначе
  assert.deepEqual(spaceColorInputs(DEFAULT_SPACE_THEME), { l: 0.5482, c: 0.250096923828125, h: 271, tint: 1, chroma: 0.22 });
  assert.equal(spaceColorInputs(undefined), null);
  assert.equal(spaceColorInputs({ hue: Number.NaN, chroma: 0.2 }), null);
  assert.equal(spaceColorInputs({ hue: 10, chroma: Number.POSITIVE_INFINITY }), null);
  assert.equal(spaceColorInputs({ hue: 10, chroma: 0.2, lightness: "0.5" as never }), null);
  assert.equal(spaceColorInputs({ hue: 10, chroma: 0.2, lightness: undefined })?.l, 0.5482);
});

test("цвет пространства: насыщенность в sRGB и подкраска как у веба", () => {
  assert.equal(gamutMapChroma(0.5, 0.05, 200), 0.05);
  assert.ok(gamutMapChroma(0.9, 0.3, 264) < 0.1);
  assert.equal(primarySurfaceTintInfluence(0.5, 0.00008), 0);
  assert.equal(primarySurfaceTintInfluence(0.11, 0.2), 0);
  assert.equal(primarySurfaceTintInfluence(0.45, 0.055), 1);
  assert.ok(Math.abs(primarySurfaceTintInfluence(0.28, 0.138) - 0.5) < 1e-9);
});

test("цвет пространства: числа как у веба, без округления, и css даёт те же числа", () => {
  const theme = { hue: 264.05213377, chroma: 0.1733912, lightness: 0.45231187 };
  const v = spaceColorInputs(theme)!;
  const c = gamutMapChroma(theme.lightness, Math.min(theme.chroma * 1.15, 0.5), theme.hue);
  assert.deepEqual(v, { l: theme.lightness, c, h: theme.hue, tint: primarySurfaceTintInfluence(theme.lightness, c), chroma: theme.chroma });
  for (const k of fixture.cases) {
    if (!k.inputs) continue;
    const written = Object.fromEntries([...k.css.matchAll(/--pachca-space-([a-z]+):([^;}]+)/g)].map((m) => [m[1]!, Number(m[2])]));
    assert.deepEqual(written, k.inputs, k.name);
  }
});
