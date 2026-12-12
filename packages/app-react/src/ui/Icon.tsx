import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { ICONS, type IconName } from "./icons.js";

export interface IconProps extends Base<SVGSVGElement> {
  /** Имя значка из набора: `plus`, `trash`, `calendar`. Других имён нет, весь набор в `icons.d.ts` рядом */
  name: IconName;
  /** Сторона в пикселях. @default 20 */
  size?: 12 | 14 | 16 | 18 | 20 | 24 | 28;
}

/** Значок строкой имени. Украшение: для кнопки из одного значка берите `IconButton`. */
export function Icon({ name, size = 20, className, style, id, ref }: IconProps) {
  return (
    <svg
      ref={ref}
      id={id}
      className={cx("pui-icon", className)}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
