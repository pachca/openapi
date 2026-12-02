import type { CSSProperties, ReactNode, Ref } from "react";
import { Spinner } from "../Spinner.js";
import { useBusy } from "./busy.js";
import { cx } from "./cx.js";
import { useField } from "./field.js";

interface CheckFrameProps {
  kind: "checkbox" | "switch";
  checked: boolean;
  onChange: (checked: boolean) => unknown;
  label: string;
  hideLabel?: boolean | undefined;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  name?: string | undefined;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  id?: string | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** Рисунок поверх родного флажка */
  children?: ReactNode;
}

/** Общее у флажка и переключателя: родной элемент, подпись справа, пояснение под ней. */
export function CheckFrame({ kind, checked, onChange, label, hideLabel, hint, error: own, required, disabled, name, className, style, id, inputRef, children }: CheckFrameProps) {
  const ids = useField({ hint, error: own, required }, id);
  const [busy, run] = useBusy();
  const error = own || ids.error;
  return (
    <div className={cx("pui-check", `pui-check-${kind}`, hideLabel && "pui-check-alone", className)} style={style} data-pui-field={ids.id} data-disabled={disabled || undefined}>
      <span className="pui-check-place" data-busy={busy || undefined}>
        <input
          {...ids.control}
          ref={inputRef}
          type="checkbox"
          role={kind === "switch" ? "switch" : undefined}
          className={kind === "switch" ? "pui-switch" : "pui-tick"}
          name={name}
          checked={checked}
          required={required}
          disabled={disabled}
          aria-busy={busy || undefined}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            void run(() => onChange(next));
          }}
        />
        {children}
        {busy && <Spinner size={16} className="pui-check-spinner" />}
      </span>
      <span className={cx("pui-check-text", hideLabel && "pui-hidden")}>
        <label id={ids.labelId} htmlFor={ids.id} className="pui-check-label" data-on={checked || undefined}>
          {label}
          {required && (
            <span className="pui-field-star" aria-hidden="true">
              {" *"}
            </span>
          )}
        </label>
        {error ? (
          <span id={`${ids.id}-error`} className="pui-field-error" role="alert">
            {error}
          </span>
        ) : hint ? (
          <span id={`${ids.id}-hint`} className="pui-field-hint">
            {hint}
          </span>
        ) : null}
      </span>
    </div>
  );
}
