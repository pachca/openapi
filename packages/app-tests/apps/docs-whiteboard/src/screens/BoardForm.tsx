import { useMutation } from "@pachca/app-react";
import { copyWhiteboardItems, FormDialog, Input, toast, useForm, WhiteboardTemplateInput } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk/server";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../../_generated/api";
import { LIMITS } from "../../shared/limits";
import { TEMPLATES } from "../templates";

interface Props {
  /** Доска, которую переименовывают. Без неё окно создаёт новую */
  board?: { id: Id<"boards">; title: string };
  onClose: () => void;
}

/** Новая доска или новое название. Новую можно начать с шаблона: его элементы создаются вместе с доской, и она открывается готовой. */
export function BoardForm({ board, onClose }: Props) {
  const create = useMutation(api.boards.create);
  const update = useMutation(api.boards.update);
  const navigate = useNavigate();
  const form = useForm({ title: board?.title ?? "" });
  const [template, setTemplate] = useState<string | null>(null);

  return (
    <FormDialog
      title={board ? "Название доски" : "Новая доска"}
      submit={board ? "Сохранить" : "Создать"}
      size={board ? "md" : "xl"}
      disabled={!!board && !form.changed}
      onClose={onClose}
      onSubmit={async () => {
        const { title } = form.values;
        if (board) {
          const updateResult = await update({ id: board.id, title });
          if (updateResult.isErr()) return updateResult;
          toast("Название сохранено", { tone: "success" });
          return;
        }
        // Копии с новыми ключами: у каждой доски свои элементы, даже из одного шаблона
        const items = TEMPLATES.find((entry) => entry.name === template)?.items;
        const idResult = await create({ title, ...(items ? { items: copyWhiteboardItems(items) } : {}) });
        if (idResult.isErr()) return idResult;
        const id = idResult.value;
        await navigate({ to: "/boards/$id", params: { id: String(id) } });
      }}
    >
      <Input label="Название" required autoFocus maxLength={LIMITS.title} placeholder="Идеи для летнего выезда" {...form.field("title")} />
      {!board && <WhiteboardTemplateInput label="С чего начать" templates={TEMPLATES} value={template} onChange={setTemplate} />}
    </FormDialog>
  );
}
