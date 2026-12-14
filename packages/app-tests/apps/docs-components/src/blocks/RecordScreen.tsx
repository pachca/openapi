import { Link } from "@tanstack/react-router";
import { Badge, Button, Card, confirm, ExpandableText, Facts, IconButton, Markdown, Menu, Page, Person, Stack, toast } from "@pachca/app-react/ui";

const REQUEST = {
  number: 14,
  title: "Монитор 27 дюймов",
  author: "Анна Орлова",
  sum: 48000,
  due: "10 декабря",
  text: "Нужен монитор **к понедельнику**: на старом мигает половина экрана.\n\n- 27 дюймов, матовый\n- подставка с регулировкой высоты\n- кабель HDMI в комплекте",
};

/**
 * Запись на своём экране, по адресу под разделом (`/requests/$id`): её открывают ссылкой из списка или из сообщения бота.
 * Экран сужает себя сам вложенным `<Page width="narrow">`, колонка не шире 800 пикселей. Его `title` и `back` встают в
 * шапку приложения вместо вкладок: стрелка «Назад», название записи и меню редких действий. Ссылка или удаление стоят
 * строкой в `footer` карточки.
 */
export function RecordScreen() {
  const remove = async () => {
    const yes = await confirm({ title: "Удаление заявки", text: "Заявка пропадёт у всех. Действие нельзя отменить.", confirm: "Удалить", danger: true });
    if (yes) toast("Заявка удалена");
  };
  return (
    <Page
      width="narrow"
      title={REQUEST.title}
      back={<Link to="/requests" />}
      actions={
        <Menu
          trigger={<IconButton icon="ellipsis" label="Действия с заявкой" />}
          items={[
            { label: "Изменить", icon: "edit", onSelect: () => toast("Открыли форму") },
            { label: "Скопировать ссылку", icon: "link", onSelect: () => toast("Ссылка скопирована", { tone: "success" }) },
          ]}
        />
      }
    >
      <Card
        title={`Заявка № ${REQUEST.number}`}
        footer={
          <Button variant="ghost" icon="trash" danger onClick={remove}>
            Удалить заявку
          </Button>
        }
      >
        <Stack gap={16}>
          <Facts
            items={[
              { label: "Состояние", value: <Badge tone="yellow">Ждёт согласования</Badge> },
              { label: "Автор", value: <Person name={REQUEST.author} /> },
              { label: "Сумма", value: `${REQUEST.sum.toLocaleString("ru-RU")} ₽` },
              { label: "Срок", value: REQUEST.due },
            ]}
          />
          {/* Длинное описание сворачивается до двух строк, текст сотрудников показывает Markdown */}
          <ExpandableText lines={2}>
            <Markdown text={REQUEST.text} />
          </ExpandableText>
        </Stack>
      </Card>
    </Page>
  );
}
