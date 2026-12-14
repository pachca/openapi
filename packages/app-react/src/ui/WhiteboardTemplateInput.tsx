import { useId } from "react";
import type { Base } from "./internal/base.js";
import { FieldFrame, useField, type FieldBase } from "./internal/field.js";
import type { WhiteboardTemplate } from "./internal/wbModel.js";
import { WhiteboardPreview } from "./WhiteboardPreview.js";

export interface WhiteboardTemplateInputProps extends Omit<FieldBase, "error" | "required">, Base<HTMLDivElement> {
  /** Шаблоны, те же, что получает доска */
  templates: readonly WhiteboardTemplate[];
  /** Название выбранного шаблона. `null`: пустая доска */
  value: string | null;
  /** Выбрали другой шаблон или пустую доску */
  onChange: (name: string | null) => void;
  /** Подпись первой карточки, без шаблона. @default "Пустая доска" */
  blank?: string;
}

/**
 * Выбор шаблона новой доски в форме: карточки с миниатюрой, первая из них пустая доска. Элементы выбранного шаблона
 * для новой доски даёт `copyWhiteboardItems(template.items)`.
 */
export function WhiteboardTemplateInput({ templates, value, onChange, blank = "Пустая доска", className, style, id, ref, ...field }: WhiteboardTemplateInputProps) {
  const ids = useField(field, id);
  const group = useId();
  const cards: readonly (WhiteboardTemplate | null)[] = [null, ...templates];
  return (
    <FieldFrame {...field} ids={ids} group className={className} style={style}>
      <div {...ids.control} ref={ref} role="radiogroup" aria-labelledby={ids.labelId} className="pui-wb-templates pui-wb-templates-pick">
        {cards.map((template) => (
          <label key={template?.name ?? ""} className="pui-wb-template" data-disabled={field.disabled || undefined}>
            <input type="radio" className="pui-hidden" name={group} checked={(template?.name ?? null) === value} disabled={field.disabled} onChange={() => onChange(template?.name ?? null)} />
            <WhiteboardPreview items={template?.items ?? []} />
            <span className="pui-wb-template-name">{template?.name ?? blank}</span>
            {template?.description && <span className="pui-wb-template-text">{template.description}</span>}
          </label>
        ))}
      </div>
    </FieldFrame>
  );
}
