import { useState } from "react";
import { Avatar, Button, Card, Checkbox, confirm, CopyField, Page, PeopleMultiSelect, Select, SettingsRow, Switch, Textarea, toast } from "@pachca/app-react/ui";

const PEOPLE = ["Анна Орлова", "Марат Галеев", "Дарья Титова", "Игорь Смирнов"].map((name, i) => ({ id: String(i + 1), name }));

/** Новое значение настройки и уведомление: иначе непонятно, что нажимать «Сохранить» не нужно. В приложении вместо `set` мутация, её ждут. */
const saved =
  <T,>(set: (value: T) => void) =>
  (value: T) => {
    set(value);
    toast("Изменения сохранены", { tone: "success" });
  };

/**
 * Настройки: карточки со строками `SettingsRow`, колонка до 800 пикселей. Выключатель, список и кнопка стоят справа от
 * названия, а поле текста, адрес для копирования и флажки сами встают под ним. Настройка с выключателем или списком
 * действует сразу, и об этом говорит уведомление «Изменения сохранены». Кнопка «Сохранить» нужна только тексту.
 * Ссылка и сброс стоят строками внизу карточки.
 */
export function SettingsScreen() {
  const [notify, setNotify] = useState(true);
  const [hour, setHour] = useState("10");
  const [approvers, setApprovers] = useState(["1", "3"]);
  const [template, setTemplate] = useState("");
  const [admins, setAdmins] = useState(true);
  const [authors, setAuthors] = useState(false);

  const reset = async () => {
    const yes = await confirm({ title: "Сброс настроек", text: "Согласующие и сводка вернутся к начальным.", confirm: "Сбросить", danger: true });
    if (yes) toast("Настройки сброшены");
  };

  return (
    <Page width="narrow">
      <Card>
        {/* Первая строка может быть шапкой: значок или аватар в start, справа кнопка */}
        <SettingsRow title="Заявки отдела" description="Бот пишет согласующим и присылает сводку" start={<Avatar name="Бот" icon="bot" size={48} decorative />}>
          <Button onClick={() => toast("Открыли форму")}>Редактировать</Button>
        </SettingsRow>
        <SettingsRow title="Новая заявка" description="Сообщение согласующим, как только она появилась">
          <Switch label="Новая заявка" checked={notify} onChange={saved(setNotify)} />
        </SettingsRow>
        <SettingsRow title="Сводка за день">
          <Select label="Время сводки" value={hour} onChange={saved(setHour)} options={[{ value: "10", label: "В 10:00" }, { value: "18", label: "В 18:00" }]} />
        </SettingsRow>
        <SettingsRow title="Согласующие" description="Достаточно согласия одного">
          <PeopleMultiSelect label="Согласующие" options={PEOPLE} value={approvers} onChange={saved(setApprovers)} />
        </SettingsRow>
      </Card>

      <Card
        title="Доступ и текст"
        footer={
          <>
            <Button icon="book-open" href="https://dev.pachca.com/guides/apps">
              Перейти в документацию
            </Button>
            <Button icon="trash" danger onClick={reset}>
              Сбросить настройки
            </Button>
          </>
        }
      >
        <SettingsRow title="Ссылка на форму" description="Её можно закрепить в чате отдела">
          <CopyField label="Ссылка на форму" value="https://app.pachca.com/apps/requests/new" />
        </SettingsRow>
        <SettingsRow title="Кто меняет настройки" description="Остальные видят только заявки">
          <Checkbox label="Администраторы пространства" checked={admins} onChange={saved(setAdmins)} />
          <Checkbox label="Авторы заявок" checked={authors} onChange={saved(setAuthors)} />
        </SettingsRow>
        <SettingsRow title="Текст сообщения" description="Пустой текст значит сообщение по умолчанию">
          <Textarea label="Текст сообщения" placeholder="Новая заявка от {автор}" rows={3} value={template} onChange={setTemplate} />
          <Button disabled={!template} onClick={() => toast("Изменения сохранены", { tone: "success" })}>
            Сохранить
          </Button>
        </SettingsRow>
      </Card>
    </Page>
  );
}
