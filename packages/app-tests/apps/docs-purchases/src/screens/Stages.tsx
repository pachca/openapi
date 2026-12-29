import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, ColorPicker, Field, ListInput, FormDialog, Input, confirm, type ListInputItem, useForm, type MenuItem } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { DEFAULT_COLOR, LIMITS, MAX_STAGES, type Stage } from "../../shared/board";


/** «Изменить» в меню колонки: название и цвет этапа. */
export function StageForm({ stage, onClose }: { stage: Stage; onClose: () => void }) {
  const update = useMutation(api.stages.update);
  const form = useForm({ name: stage.name, color: stage.color });
  return (
    <FormDialog
      title="Этап"
      submit="Сохранить"
      onSubmit={() => update({ key: stage.key, ...form.values })}
      onClose={onClose}
    >
      <Input label="Название" required maxLength={LIMITS.stage} placeholder="Доставка" {...form.field("name")} />
      <Field label="Цвет">
        <ColorPicker value={form.values.color} onChange={(color) => form.set("color", color)} />
      </Field>
    </FormDialog>
  );
}

/**
 * Пункты меню «…» в строке названия колонки: изменить, переставить, удалить. В окне «Этапы доски» этапы перетаскивают.
 * `count` заявок в этапе: в непустом сервер откажет сам, спрашивать незачем.
 */
export function useStageMenu(onEdit: (stage: Stage) => void) {
  const reorder = useMutation(api.stages.reorder);
  const remove = useMutation(api.stages.remove);
  return (stages: Stage[], i: number, count: number): MenuItem[] => {
    const stage = stages[i]!;
    const ask = async () => {
      if (count === 0 && !(await confirm({ title: "Удаление этапа", text: `Этап «${stage.name}» пропадёт с доски. Действие нельзя отменить.`, confirm: "Удалить", danger: true }))) return;
      return remove({ key: stage.key });
    };
    return [
      { label: "Изменить", icon: "edit", onSelect: () => onEdit(stage) },
      i > 0 && { label: "Левее", icon: "arrow-left", onSelect: () => reorder({ key: stage.key, to: i - 1 }) },
      i < stages.length - 1 && { label: "Правее", icon: "arrow-right", onSelect: () => reorder({ key: stage.key, to: i + 1 }) },
      { label: "Удалить этап", icon: "trash", danger: true, onSelect: ask },
    ];
  };
}

/** Окно «Этапы»: все колонки доски по порядку, правка по нажатию, новый этап кнопкой внизу. */
/** Окно «Настройки» доски: этапы как варианты опроса. Сохранённые переставляют и убирают, у нового выбирают цвет и название; сохраняют разом. Переименовать этап: «Изменить» в меню колонки. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const stagesResult = useQuery(api.stages.list);
  if (stagesResult && stagesResult.isErr()) return <ErrorScreen error={stagesResult.error} />;
  const stages = stagesResult?.value;
  return stages === undefined ? null : <SettingsForm stages={stages} onClose={onClose} />;
}

function SettingsForm({ stages, onClose }: { stages: Stage[]; onClose: () => void }) {
  const save = useMutation(api.stages.save);
  const [items, setItems] = useState<ListInputItem[]>(stages.map((s) => ({ id: s.key, label: s.name, color: s.color, fixed: true })));
  return (
    <FormDialog
      title="Настройки"
      submit="Сохранить"
      onSubmit={() => save({ stages: items.filter((i) => i.label.trim()).map((i) => ({ key: i.id, name: i.label, color: i.color ?? DEFAULT_COLOR })) })}
      onClose={onClose}
    >
      <ListInput
        label="Этапы"
        hint={`Максимум ${MAX_STAGES} этапов`}
        required
        colors
        min={1}
        max={MAX_STAGES}
        maxLength={LIMITS.stage}
        placeholder="Этап"
        addLabel="Добавить этап"
        value={items}
        onChange={setItems}
      />
    </FormDialog>
  );
}
