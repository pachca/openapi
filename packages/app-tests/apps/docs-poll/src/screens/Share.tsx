import { useState } from "react";
import { useAction } from "@pachca/app-react";
import { Banner, CopyField, FormDialog, toast, Select } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import type { Id } from "@pachca/app-sdk/server";
import { useChats } from "../useChats";

interface Props {
  id: Id<"polls">;
  link: string;
  closed: boolean;
  /** Чат, участников которого спрашивает опрос: он выбран заранее */
  chat?: string;
  created?: boolean;
  onClose: () => void;
}

/** Отправить опрос в чат. Пишет бот приложения, а в чат, где его нет, сообщение уходит от имени того, кто нажал. С `created` это шаг сразу после создания. */
export function Share({ id, link, closed, chat: preset, created, onClose }: Props) {
  const send = useAction(api.share.send);
  const { options, failed } = useChats();
  const [chat, setChat] = useState(preset ?? "");
  const button = closed ? "Посмотреть итоги" : "Проголосовать";

  return (
    <FormDialog
      title={created ? "Опрос создан" : "Отправить в чат"}
      submit="Отправить"
      onClose={onClose}
      onSubmit={async () => {
        const fromResult = await send({ id, chatId: chat });
        if (fromResult.isErr()) return fromResult;
        const from = fromResult.value;
        toast(from === "bot" ? "Бот отправил опрос в чат" : "Опрос отправлен в чат от вашего имени", { tone: "success" });
      }}
    >
      {created && <Banner tone="green">Участники увидят его в приложении. Чтобы ответили быстрее, отправьте опрос в чат.</Banner>}
      {failed && <Banner tone="yellow">Чаты не загрузились: {failed}. Скопируйте ссылку и отправьте её сами.</Banner>}
      <Select
        searchable
        label="Чат"
        required
        placeholder="Выберите чат"
        options={options}
        value={chat}
        onChange={setChat}
        hint={`В чат уйдёт вопрос и кнопка «${button}». Напишет бот приложения, а если его в чате нет, сообщение уйдёт от вашего имени`}
      />
      <CopyField label="Ссылка на опрос" value={link} />
    </FormDialog>
  );
}
