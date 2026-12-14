import type { ReactNode } from "react";
import { Button } from "./Button.js";
import { Dialog } from "./Dialog.js";
import { Form } from "./Form.js";
import type { Base } from "./internal/base.js";

export interface FormDialogProps extends Base<HTMLDivElement> {
  /** Заголовок окна: «Новая заявка», «Изменить роль» */
  title: ReactNode;
  /** Текст кнопки отправки: «Создать», «Сохранить» */
  submit: string;
  /** Отправить. После успеха окно закроется само, при отказе останется с введённым и строкой ошибки */
  onSubmit: () => unknown;
  /** Закрыть окно: после успеха, по «Отменить», крестику, Esc или нажатию мимо (на телефоне касание мимо окна его не закрывает). В узком окне на компьютере вместо крестика стрелка «Назад» слева от заголовка. Уберите окно из разметки */
  onClose: () => unknown;
  /** Поля, одно под другим */
  children: ReactNode;
  /** Ширина: `md` 420, `lg` 520, `xl` 760. В окне уже 720 пикселей окно занимает весь экран и выезжает справа. @default "md" */
  size?: "md" | "lg" | "xl";
  /** Красная кнопка: отправка что-то удаляет */
  danger?: boolean;
  /** Не давать отправить: `disabled={!form.changed}` */
  disabled?: boolean;
}

/** Окно с формой: создать или изменить запись. Открыто, пока отрисовано: `{adding && <FormDialog … />}`. */
export function FormDialog({ title, submit, onSubmit, onClose, children, size, danger, disabled, className, style, id, ref }: FormDialogProps) {
  return (
    <Dialog ref={ref} id={id} className={className} style={style} title={title} onClose={onClose} {...(size && { size })}>
      <Form submit={submit} onSubmit={onSubmit} danger={danger} disabled={disabled} actions={<Button onClick={() => onClose()}>Отменить</Button>}>
        {children}
      </Form>
    </Dialog>
  );
}
