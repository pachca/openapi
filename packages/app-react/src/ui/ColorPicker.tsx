import type { CSSProperties } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

/** Цвета тегов Пачки по порядку: ими же красят этапы доски, категории, метки. */
export const COLORS = ["#F5317F", "#FFA84F", "#54D169", "#39D7B9", "#029CF5", "#1270E3", "#8739E5", "#B122E5", "#E83A30", "#E86830", "#C67D53", "#E88C30", "#E6D739", "#A0DF31", "#30C9E8", "#848484", "#333333"] as const;

/** Названия цветов для экранного диктора. */
const NAMES = ["Розовый", "Оранжевый", "Зелёный", "Бирюзовый", "Голубой", "Синий", "Фиолетовый", "Пурпурный", "Красный", "Морковный", "Коричневый", "Охра", "Жёлтый", "Салатовый", "Бирюзово-голубой", "Серый", "Чёрный"];

/** Название цвета из `COLORS` для диктора и подсказки. */
export const colorName = (color: string): string => NAMES[COLORS.findIndex((c) => c.toLowerCase() === color.toLowerCase())] ?? color;

export interface ColorPickerProps extends Base<HTMLDivElement> {
  /** Выбранный цвет: один из цветов тегов Пачки, `#RRGGBB` */
  value: string | undefined;
  /** Выбрали другой цвет */
  onChange: (color: string) => unknown;
  /** Название для экранного диктора: подписи на экране нет, в форме её даёт `Field`. @default "Цвет" */
  ariaLabel?: string;
}

/** Выбор цвета кружками, как цвет тега в Пачке: сетка цветов тегов без подписи, выбранный обведён кольцом своего цвета. В `Popover` у кружка строки или в форме внутри `Field label="Цвет"`. */
export function ColorPicker({ value, onChange, ariaLabel = "Цвет", className, style, id, ref }: ColorPickerProps) {
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-colors", className)} role="radiogroup" aria-label={ariaLabel}>
      <div className="pui-colors-grid">
        {COLORS.map((color) => {
          const chosen = value?.toLowerCase() === color.toLowerCase();
          return (
            <button key={color} type="button" role="radio" aria-checked={chosen} aria-label={colorName(color)} title={colorName(color)} className="pui-colors-swatch" style={{ "--pui-swatch": color } as CSSProperties} onClick={() => void onChange(color)} />
          );
        })}
      </div>
    </div>
  );
}
