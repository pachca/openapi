/** Настройка цвета пространства: тон 0..360, насыщенность 0..1, светлота 0..1. */
export interface SpaceTheme {
  hue: number;
  chroma: number;
  lightness?: number | null;
}

/** Пять входов CSS: `--pachca-space-l`, `-c`, `-h`, `-tint`, `-chroma`. */
export interface SpaceColorInputs {
  /** Светлота основного цвета 0..1. */
  l: number;
  /** Насыщенность основного цвета в пределах sRGB. */
  c: number;
  /** Тон 0..360. */
  h: number;
  /** Насколько серые берут оттенок основного цвета, 0..1. */
  tint: number;
  /** Насыщенность из настройки пространства 0..1: от неё подкраска серых. */
  chroma: number;
}

export declare const DEFAULT_SPACE_THEME: Readonly<{ hue: number; chroma: number; lightness: number }>;
export declare function gamutMapChroma(L: number, C: number, H: number): number;
export declare function primarySurfaceTintInfluence(L: number, C: number): number;
export declare function spaceColorInputs(theme: SpaceTheme | null | undefined): SpaceColorInputs | null;
export declare function spaceColorCss(theme: SpaceTheme | null | undefined): string;
