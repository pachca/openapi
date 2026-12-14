import { useMutation } from "@pachca/app-react";
import { FormDialog, Input, toast, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk/server";
import { useNavigate } from "@tanstack/react-router";
import { api } from "../../_generated/api";
import { LIMITS } from "../../shared/limits";

interface Props {
  /** Доска, которую переименовывают. Без неё окно создаёт новую */
  board?: { id: Id<"boards">; title: string };
  onClose: () => void;
}

/** Новая доска или новое название. Новая открывается сразу: шаблон предлагает уже сама пустая доска. */
export function BoardForm({ board, onClose }: Props) {
  const create = useMutation(api.boards.create);
  const update = useMutation(api.boards.update);
  const navigate = useNavigate();
  const form = useForm({ title: board?.title ?? "" });

  return (
    <FormDialog
      title={board ? "Название доски" : "Новая доска"}
      submit={board ? "Сохранить" : "Создать"}
      disabled={!!board && !form.changed}
      onClose={onClose}
      onSubmit={async () => {
        const { title } = form.values;
        if (board) {
          await update({ id: board.id, title });
          toast("Название сохранено", { tone: "success" });
          return;
        }
        const id = await create({ title });
        await navigate({ to: "/boards/$id", params: { id: String(id) } });
      }}
    >
      <Input label="Название" required autoFocus maxLength={LIMITS.title} placeholder="Идеи для летнего выезда" {...form.field("title")} />
    </FormDialog>
  );
}
