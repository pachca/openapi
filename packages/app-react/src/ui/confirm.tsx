import { useSyncExternalStore } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Button } from "./Button.js";
import { Dialog } from "./Dialog.js";
import { mountPart } from "./internal/host.js";

export interface ConfirmOptions {
  /** Вопрос или действие: «Удаление заявки» */
  title: string;
  /** Что произойдёт. Если не отменить, так и напишите */
  text?: string;
  /** Кнопка согласия: глагол, «Удалить» */
  confirm: string;
  /** Кнопка отказа. @default "Отменить" */
  cancel?: string;
  /** Действие удаляет или необратимо: кнопка красная */
  danger?: boolean;
}

interface Question extends ConfirmOptions {
  id: number;
  answer: (yes: boolean) => void;
}

let queue: readonly Question[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: readonly Question[]) => {
  queue = next;
  for (const listener of listeners) listener();
};
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

/** Спросить перед действием, Esc и нажатие мимо окна это отказ: `if (await confirm({ title: "Удаление заявки", text: "Действие нельзя отменить.", confirm: "Удалить", danger: true })) await remove({ id })`. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const id = nextId++;
    const answer = (yes: boolean) => {
      set(queue.filter((q) => q.id !== id));
      resolve(yes);
    };
    set([...queue, { ...options, id, answer }]);
    mountPart("confirm", Confirm);
  });
}

/** Вопросы по одному: следующий после ответа на предыдущий. */
function Confirm() {
  const first = useSyncExternalStore(subscribe, () => queue)[0];
  if (!first) return null;
  const { id, title, text, confirm: yes, cancel = "Отменить", danger, answer } = first;
  return (
    <Dialog
      key={id}
      className="pui-confirm"
      title={title}
      onClose={() => answer(false)}
      actions={
        <>
          <Button onClick={() => answer(false)}>{cancel}</Button>
          <Button variant={danger ? "danger" : "primary"} onClick={() => answer(true)}>
            {yes}
          </Button>
        </>
      }
    >
      {text && <BaseDialog.Description>{text}</BaseDialog.Description>}
    </Dialog>
  );
}
