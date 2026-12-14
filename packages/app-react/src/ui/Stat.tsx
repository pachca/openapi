import { useCallback, useId, type ReactElement, type ReactNode } from "react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Icon } from "./Icon.js";
import { Progress } from "./Progress.js";
import { Sparkline } from "./Sparkline.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import type { ChartTone } from "./internal/chart.js";
import { cx } from "./internal/cx.js";
import { isEmpty } from "./internal/empty.js";
import { popupPadding } from "./internal/hostControls.js";
import { setOpener } from "./internal/layers.js";
import { Open } from "./internal/open.js";

export interface StatProgress {
  /** Сколько уже есть */
  value: number;
  /** Сколько всего */
  max: number;
  /** Деления вместо сплошной полосы, как у `Progress`: «6 из 9» */
  segments?: boolean;
}

export interface StatChange {
  /** На сколько процентов изменилось значение: `12` или `-3,5`. `null`, когда сравнить не с чем: строка скажет «Мало данных для сравнения» */
  value: number | null;
  /** С чем сравнивают. @default "к прошлому периоду" */
  label?: string;
  /** Какое изменение хорошее. С `"up"` рост зелёный, а падение красное, с `"down"` наоборот: ошибки, отказы, время ответа. Без него строка серая: у числа вызовов хорошей стороны нет */
  better?: "up" | "down";
}

export interface StatProps extends Base<HTMLDivElement> {
  /** Что измеряется */
  label: string;
  /** Значение. Число получает разряды: 12 500. Пустое (`null`, `""`, `false`) показано как «—» */
  value: ReactNode;
  /** Серая подпись на строке значения, справа от него: «0,2% вызовов» */
  aside?: ReactNode;
  /** Пояснение под значением: «на 12% больше, чем в ноябре» */
  hint?: ReactNode;
  /** Полоса выполнения под значением */
  progress?: StatProgress;
  /** Как менялось значение: линия во всю ширину под числом, шкала от нуля */
  trend?: readonly (number | null)[];
  /** Цвет линии. @default "blue" */
  trendTone?: ChartTone;
  /** Изменение к прошлому периоду последней строкой: «↗ +12% к прошлому периоду». Знак и стрелку ставит компонент */
  change?: StatChange;
  /** Пояснение за значком «i» в углу: что это за показатель и как его читать. Открывается наведением, нажатием и с клавиатуры */
  info?: ReactNode;
  /** Нажатие на показатель: открыть, где он расписан. Нажимается вся плашка */
  onClick?: () => unknown;
  /** Ссылка роутера вместо `onClick`: `render={<Link to="/errors" />}` */
  render?: ReactElement;
}

const number = (value: number) => Math.abs(value).toLocaleString("ru-RU", { maximumFractionDigits: 1 });

// Строка изменения, как под показателем в Пачке: стрелка, знак, процент и с чем сравнивают
function Change({ value, label = "к прошлому периоду", better }: StatChange) {
  if (value === null) return <div className="pui-stat-change">Мало данных для сравнения</div>;
  if (value === 0) return <div className="pui-stat-change">0% {label}</div>;
  const good = better ? value > 0 === (better === "up") : undefined;
  return (
    <div className={cx("pui-stat-change", good !== undefined && (good ? "pui-stat-change-good" : "pui-stat-change-bad"))}>
      <Icon name={value > 0 ? "arrow-up-right" : "arrow-down-right"} size={14} />
      <span>
        {value > 0 ? "+" : "−"}
        {number(value)}% {label}
        {good !== undefined && <span className="pui-hidden">{good ? ", это лучше" : ", это хуже"}</span>}
      </span>
    </div>
  );
}

// Значок с пояснением в углу: панель открывается наведением через 150 мс, нажатием и с клавиатуры
function Info({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const setPopup = useCallback((node: HTMLDivElement | null) => void (node && setOpener(node, document.getElementById(id))), [id]);
  return (
    <BasePopover.Root>
      <BasePopover.Trigger id={id} openOnHover delay={150} className="pui-stat-info" aria-label={`Пояснение «${label}»`}>
        <Icon name="info" size={14} />
      </BasePopover.Trigger>
      <BasePopover.Portal className="pui-portal">
        <BasePopover.Positioner className="pui-positioner" positionMethod="fixed" sideOffset={6} collisionPadding={popupPadding()}>
          <BasePopover.Popup ref={setPopup} className="pui-popup pui-stat-tip" data-pui-layer="" initialFocus={false} aria-labelledby={id}>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

/** Показатель: название, крупное значение с подписью, линия изменений, пояснение, полоса и строка «к прошлому периоду». Несколько ставьте в `Grid`. */
export function Stat({ label, value, aside: note, hint, progress, trend, trendTone = "blue", change, info, onClick, render, className, ...rest }: StatProps) {
  const [busy, run] = useBusy();
  const opens = !!(onClick || render);
  const shown = <div className="pui-stat-value">{isEmpty(value) ? "—" : typeof value === "number" ? value.toLocaleString("ru-RU") : value}</div>;
  return (
    <div {...rest} className={cx("pui-stat", opens && "pui-stat-opens", className)}>
      <div className="pui-stat-label">
        {opens ? (
          <Open busy={busy} onOpen={onClick && (() => void run(onClick))} render={render} className="pui-stat-open">
            {label}
          </Open>
        ) : (
          label
        )}
      </div>
      {isEmpty(note) ? (
        shown
      ) : (
        <div className="pui-stat-figure">
          {shown}
          <span className="pui-stat-note">{note}</span>
        </div>
      )}
      {trend && <Sparkline ariaLabel={label} values={trend} tone={trendTone} fromZero />}
      {hint && <div className="pui-stat-hint">{hint}</div>}
      {progress && <Progress value={progress.value} max={progress.max} segments={progress.segments} ariaLabel={label} />}
      {change && <Change {...change} />}
      {!isEmpty(info) && <Info label={label}>{info}</Info>}
    </div>
  );
}
