import { CopyButton } from "./CopyButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface CopyFieldProps extends Omit<FieldBase, "required">, Base<HTMLInputElement> {
  /** Значение: адрес вебхука, токен, ссылка-приглашение */
  value: string;
  /** Моноширинный шрифт для ключей и токенов. @default false */
  mono?: boolean;
  /** Скопировали: например, отметить, что ссылку уже раздали. Может вернуть промис, отказ покажет уведомление */
  onCopy?: () => unknown;
}

/** Значение только для чтения с кнопкой «Скопировать»: адрес, ключ, ссылка. */
export function CopyField({ value, mono = false, onCopy, className, style, id, ref, ...field }: CopyFieldProps) {
  const ids = useField(field, id);
  return (
    <FieldFrame {...field} ids={ids} className={className} style={style}>
      <div className="pui-copy-field" data-disabled={field.disabled || undefined}>
        <input
          {...ids.control}
          ref={ref}
          className={cx("pui-copy-field-input", mono && "pui-copy-field-mono")}
          value={value}
          readOnly
          disabled={field.disabled}
          spellCheck={false}
          onFocus={(event) => event.currentTarget.select()}
        />
        <CopyButton value={value} disabled={field.disabled} onCopy={onCopy} />
      </div>
    </FieldFrame>
  );
}
