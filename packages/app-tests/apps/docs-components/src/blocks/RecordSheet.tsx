import { useState } from "react";
import { Badge, Button, confirm, Divider, ExpandableText, Facts, List, ListItem, Markdown, Menu, Person, Sheet, toast } from "@pachca/app-react/ui";

const REQUESTS = [
  { id: 141, title: "Кофемашина на 3-й этаж", author: "Игорь Смирнов", sum: 74900, kind: "Офис", date: "10.12.2026", comment: "Старая течёт, чинить дороже новой." },
  { id: 142, title: "Монитор 27 дюймов", author: "Дарья Титова", sum: 32900, kind: "Техника", date: "11.12.2026", comment: "" },
  { id: 143, title: "Кресла для переговорной", author: "Анна Орлова", sum: 86400, kind: "Мебель", date: "12.12.2026", comment: "Шесть штук, как в малой переговорной." },
];
type Request = (typeof REQUESTS)[number];

/** Панель одной записи: шапка, название с кнопками решения, поля. */
function Details({ request, onClose }: { request: Request; onClose: () => void }) {
  const remove = async () => {
    const yes = await confirm({ title: "Удаление заявки", text: `Заявка «${request.title}» пропадёт у всех. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (yes) onClose();
  };
  return (
    <Sheet
      title="Заявка"
      description={`№ ${request.id} · подана ${request.date}`}
      headerActions={
        <Menu
          label="Действия с заявкой"
          items={[
            { label: "Редактировать", icon: "edit", onSelect: () => toast("Открыли форму") },
            { label: "Удалить", icon: "trash", danger: true, onSelect: remove },
          ]}
        />
      }
      heading={request.title}
      actions={
        <>
          <Button variant="primary" icon="check" onClick={onClose}>
            Согласовать
          </Button>
          <Button icon="x" onClick={onClose}>
            Отклонить
          </Button>
        </>
      }
      onClose={onClose}
    >
      <Facts
        items={[
          { label: "Сумма", icon: "banknote", value: `${request.sum.toLocaleString("ru-RU")} ₽` },
          { label: "Категория", icon: "tag", value: request.kind },
          { label: "Статус", icon: "circle-check", value: <Badge tone="yellow">Ждёт согласования</Badge> },
        ]}
      />
      <Divider />
      <Facts
        items={[
          { label: "Автор", value: <Person name={request.author} /> },
          ...(request.comment ? [{ label: "Комментарий", value: <ExpandableText lines={4}><Markdown text={request.comment} /></ExpandableText> }] : []),
        ]}
      />
    </Sheet>
  );
}

/**
 * Запись в панели: подробности, которые смотрят и закрывают, чтобы вернуться в то же место списка, доски или таблицы.
 * Панель открыта, пока она в разметке. Шапка говорит, что это за запись, редкие действия стоят в ней значком с меню.
 * Название записи крупно в `heading`, под ним в `actions` то, зачем сотрудник пришёл: одна кнопка или две для решения. Ниже
 * поля: со значком у короткого значения, без значка у длинного текста и сотрудника, длинное описание свёрнуто до «Подробнее».
 * Если на запись ведёт ссылка из чата, панель получает свой адрес внутри раздела (`/requests/$id`), а список остаётся под ней. Внизу справа кнопок нет: они бывают
 * только у окна. В сайдбаре Пачки и на телефоне панель занимает всю ширину.
 */
export function RecordSheet() {
  const [open, setOpen] = useState<Request>();
  return (
    <>
      <List ariaLabel="Заявки">
        {REQUESTS.map((request) => (
          <ListItem key={request.id} title={request.title} description={request.author} meta={`${request.sum.toLocaleString("ru-RU")} ₽`} onClick={() => setOpen(request)} />
        ))}
      </List>
      {open && <Details request={open} onClose={() => setOpen(undefined)} />}
    </>
  );
}
