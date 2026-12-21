import { useId } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { warnOnce } from "./internal/warn.js";

export interface ProgressProps extends Base<HTMLDivElement> {
  /** Сколько уже есть */
  value: number;
  /** Сколько всего. @default 100 */
  max?: number;
  /** Подпись над полосой слева: что она измеряет. Справа в той же строке значение, как у `Slider` */
  label?: string;
  /** Имя для экранного диктора, когда подписи на экране нет: рядом уже написано, что измеряет полоса. Без `label` обязательно */
  ariaLabel?: string;
  /** Текст значения справа от `label`. @default «12 из 20», при `max` 100 проценты: «60%» */
  format?: (value: number, max: number) => string;
  /** Деления вместо сплошной полосы, по одному на единицу: явка «6 из 9», шаги «2 из 5». Больше 24 делений не рисует, полоса остаётся сплошной */
  segments?: boolean;
  /** Цвет полосы, когда заполненное говорит о плохом или хорошем: `red` у просроченного, `green` у сделанного. По умолчанию основной цвет */
  tone?: "red" | "yellow" | "green";
}

const formatProgress = (value: number, max: number) => (max === 100 ? `${Math.round(value)}%` : `${value.toLocaleString("ru-RU")} из ${max.toLocaleString("ru-RU")}`);

/** Полоса выполнения. С `label` над ней подпись и значение, с `segments` она из делений: видно, скольких не хватает. */
export function Progress({ value, max = 100, label, ariaLabel, format = formatProgress, segments, tone, className, style, id, ref, ...rest }: ProgressProps) {
  const labelId = useId();
  const limit = max > 0 ? max : 0;
  const now = Math.min(Math.max(value || 0, 0), limit);
  if (!label && !ariaLabel) warnOnce("Progress: без label и ariaLabel экранный диктор не скажет, что измеряет полоса");
  const ticks = segments && Number.isInteger(limit) && limit > 0 && limit <= 24;
  const named = label ? { "aria-labelledby": labelId, "aria-valuetext": format(now, limit) } : { "aria-label": ariaLabel };
  // Без подписи свойства и ref получает сама полоса, с подписью блок вместе с ней
  const own = label ? {} : { ...rest, ref, id, style };
  const bar = (
    <div {...own} {...named} className={cx("pui-progress", ticks && "pui-progress-segments", tone && `pui-progress-${tone}`, !label && className)} role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={now}>
      {ticks ? Array.from({ length: limit }, (_, i) => <span key={i} className="pui-progress-tick" data-on={i < Math.round(now) || undefined} />) : <div className="pui-progress-fill" style={{ width: `${limit ? (now / limit) * 100 : 0}%` }} />}
    </div>
  );
  if (!label) return bar;
  return (
    <div {...rest} ref={ref} id={id} style={style} className={cx("pui-progress-field", className)}>
      <div className="pui-progress-head">
        <span id={labelId} className="pui-field-label">
          {label}
        </span>
        <span className="pui-progress-value">{format(now, limit)}</span>
      </div>
      {bar}
    </div>
  );
}
