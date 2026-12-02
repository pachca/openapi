/** Настройка цвета пространства: тон 0..360, насыщенность 0..0.37, светлота 0..1. */
export interface SpaceTheme {
  hue: number;
  chroma: number;
  lightness?: number | null;
}

/** Четыре входа CSS: `--pachca-space-l`, `-c`, `-h`, `-tint`. */
export interface SpaceColorInputs {
  l: number;
  c: number;
  h: number;
  tint: number;
}

export declare const DEFAULT_SPACE_THEME: Readonly<{ hue: number; chroma: number; lightness: number }>;
export declare function gamutMapChroma(L: number, C: number, H: number): number;
export declare function primarySurfaceTintInfluence(L: number, C: number): number;
export declare function spaceColorInputs(theme: SpaceTheme | null | undefined): SpaceColorInputs | null;
export declare function spaceColorCss(theme: SpaceTheme | null | undefined): string;
