import { Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Grid } from "./Grid.js";
import { Row } from "./Row.js";
import { Stack } from "./Stack.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";

export interface FieldProps extends FieldBase, Base<HTMLDivElement> {
  /** Свой элемент ввода. Подпись, подсказку и ошибку поле свяжет с ним само. Несколько элементов, в том числе в `Row` или `div`, станут группой с этой подписью. Форма проверит `required`, только когда внутри один родной `input`, `select` или `textarea`. Иначе, пока значения нет, не давайте отправить форму свойством `disabled` у `Form` или `FormDialog` */
  children: ReactNode;
}

/** Подпись, подсказка и ошибка вокруг своего элемента ввода. У готовых полей они уже есть. */
export function Field({ children, className, style, id, ref, ...field }: FieldProps) {
  const single = isValidElement(children) ? (children as ReactElement<Record<string, unknown>>) : undefined;
  const child = single && !holdsSeveral(single) ? single : undefined;
  const ids = useField(field, id ?? (child?.props.id as string | undefined));
  const common = { ids, className: cx("pui-own-field", className), style };
  if (child) {
    const native = typeof child.type === "string" && field.required !== undefined ? { required: field.required } : {};
    const disabled = field.disabled !== undefined ? { disabled: field.disabled } : {};
    return (
      <FieldFrame {...field} {...common}>
        {cloneElement(child, { ...ids.control, ...native, ...disabled })}
      </FieldFrame>
    );
  }
  return (
    <FieldFrame {...field} {...common} group>
      <div ref={ref} className="pui-own-group" role="group" aria-labelledby={ids.labelId} aria-describedby={ids.control["aria-describedby"]}>
        {children}
      </div>
    </FieldFrame>
  );
}

/** Обёртка с несколькими элементами внутри: подпись относится к группе, а не к обёртке. Свой компонент считается элементом ввода. */
function holdsSeveral(child: ReactElement<Record<string, unknown>>): boolean {
  if (child.type === Fragment || child.type === Row || child.type === Stack || child.type === Grid) return true;
  if (typeof child.type !== "string" || /^(input|select|textarea|button)$/.test(child.type)) return false;
  const role = child.props.role;
  return typeof role !== "string" || role === "group"; // div с ролью поля ввода остаётся элементом
}
