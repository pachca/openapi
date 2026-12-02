import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

export interface DividerProps extends Base {
  /** Слово посередине линии: «или по почте» */
  label?: string;
}

/** Тонкая линия между частями. Между строками списка и настроек не нужна: там она уже есть. */
export function Divider({ label, className, ref, ...rest }: DividerProps) {
  if (!label) return <hr {...rest} ref={ref as never} className={cx("pui-divider", className)} />;
  return (
    <div {...rest} ref={ref as never} className={cx("pui-divider-label", className)} role="separator" aria-label={label}>
      <span>{label}</span>
    </div>
  );
}
