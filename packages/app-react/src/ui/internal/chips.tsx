import { useLayoutEffect, type CSSProperties, type ReactNode, type Ref, type RefObject } from "react";
import { Spinner } from "../Spinner.js";
import { cx } from "./cx.js";
import { useEdges } from "./edges.js";
import { FieldFrame, useField } from "./field.js";

interface ChipLabelProps {
  option: { label: string; count?: number; start?: ReactNode };
  busy: boolean;
}

/** Текст кнопки фильтра со счётчиком, пока применяется, на его месте кружок. */
export function ChipLabel({ option, busy }: ChipLabelProps) {
  return (
    <>
      <span className="pui-segment-label">
        {option.start}
        {option.label}
        {option.count !== undefined && <span className="pui-chip-count">{option.count}</span>}
      </span>
      {busy && <Spinner size={16} className="pui-check-spinner" />}
    </>
  );
}

/** Ряд прокручивается вбок: края растворяются, выбранная кнопка не остаётся за краем. */
export function useRowScroll(row: RefObject<HTMLElement | null>, value: string): void {
  useEdges(row);
  useLayoutEffect(() => {
    const box = row.current;
    const chip = box?.querySelector(":checked")?.parentElement;
    if (!box || !chip || box.scrollWidth <= box.clientWidth) return;
    const left = chip.offsetLeft;
    if (left < box.scrollLeft) box.scrollLeft = left;
    else if (left + chip.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = left + chip.offsetWidth - box.clientWidth;
  }, [row, value]);
}

interface ChipRowProps {
  label: string;
  hideLabel: boolean;
  role: "radiogroup" | "group";
  busy: boolean;
  rowRef: Ref<HTMLDivElement>;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  id?: string | undefined;
  children: ReactNode;
}

/** Ряд кнопок фильтра. Над списком подпись читает только экранный диктор, в форме она стоит над рядом, как у поля. */
export function ChipRow({ label, hideLabel, role, busy, rowRef, className, style, id, children }: ChipRowProps) {
  const ids = useField({}, id);
  const row = (
    <div
      ref={rowRef}
      id={id}
      role={role}
      aria-label={hideLabel ? label : undefined}
      aria-labelledby={hideLabel ? undefined : ids.labelId}
      aria-busy={busy || undefined}
      className={cx("pui-filter", hideLabel && className)}
      style={hideLabel ? style : undefined}
    >
      {children}
    </div>
  );
  if (hideLabel) return row;
  return (
    <FieldFrame ids={ids} label={label} group className={className} style={style}>
      {row}
    </FieldFrame>
  );
}
