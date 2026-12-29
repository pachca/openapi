import { useState } from "react";
import { useAction } from "@pachca/app-react";
import { Banner, CopyField, FormDialog, toast, Select } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk/server";
import { api } from "../../_generated/api";
import { useChats } from "../useChats";

interface Props {
  id: Id<"boards">;
  link: string;
  onClose: () => void;
}

/** Отправить доску в чат. Пишет бот приложения, а в чат, где его нет, сообщение уходит от имени того, кто нажал. Ссылку можно и просто скопировать. */
export function Share({ id, link, onClose }: Props) {
  const send = useAction(api.share.send);
  const { options, failed } = useChats();
  const [chat, setChat] = useState("");

  return (
    <FormDialog
      title="Отправить в чат"
      submit="Отправить"
      onClose={onClose}
      onSubmit={async () => {
        const fromResult = await send({ id, chatId: chat });
        if (fromResult.isErr()) return fromResult;
        const from = fromResult.value;
        toast(from === "bot" ? "Бот отправил доску в чат" : "Доска отправлена в чат от вашего имени", { tone: "success" });
      }}
    >
      {failed && <Banner tone="yellow">Чаты не загрузились: {failed}. Скопируйте ссылку и отправьте её сами.</Banner>}
      <Select
          searchable
        label="Чат"
        required
        placeholder="Выберите чат"
        options={options}
        value={chat}
        onChange={setChat}
        hint="В чат уйдёт название и кнопка «Открыть доску». Напишет бот приложения, а если его в чате нет, сообщение уйдёт от вашего имени"
      />
      <CopyField label="Ссылка на доску" value={link} />
    </FormDialog>
  );
}
