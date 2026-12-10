import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import {
  Avatar,
  AvatarGroup,
  Counter,
  Board,
  BoardCard,
  Button,
  Card,
  confirm,
  Dot,
  EmojiIcon,
  Empty,
  Facts,
  Grid,
  IconButton,
  List,
  ListItem,
  LoadMore,
  Menu,
  Pagination,
  Person,
  PersonCard,
  Progress,
  Row,
  Select,
  SettingsRow,
  Stack,
  Stat,
  Steps,
  Switch,
  Table,
  Badge,
  Text,
  toast,
  today,
  addDays,
  Tag,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function ListExample() {
  const [people, setPeople] = useState(["Анна Орлова", "Марат Галеев", "Дарья Титова"]);
  return (
    <List label="Кто дежурит" empty={<Empty icon="users" title="Дежурных пока нет" />}>
      {people.map((name) => (
        <ListItem
          key={name}
          title={name}
          start={<Avatar name={name} />}
          end={
            <IconButton
              icon="x"
              label="Убрать"
              onClick={() => setPeople(people.filter((one) => one !== name))}
            />
          }
        />
      ))}
    </List>
  );
}

export function ListItemExample() {
  return (
    <List label="Заявки">
      <ListItem
        title="Монитор 27 дюймов"
        badge={<Badge tone="yellow">Ждёт</Badge>}
        description="Дарья Титова"
        meta="до 10 декабря"
        start={<EmojiIcon emoji="🖥️" />}
        end={<Button size="sm">Согласовать</Button>}
        onClick={() => toast("Открыли заявку")}
      />
      <ListItem
        title="Пропуск в новый офис"
        badge={<Counter value={2} />}
        description="Анна Орлова"
        start={<EmojiIcon emoji="🪪" />}
        render={<Link to="/archive" />}
      />
    </List>
  );
}

export function PaginationExample() {
  const titles = Array.from({ length: 240 }, (_, index) => `Заявка № ${index + 1}`);
  const pageSize = 20;
  const [page, setPage] = useState(1);
  return (
    <>
      <List label="Заявки">
        {titles.slice((page - 1) * pageSize, page * pageSize).map((title) => (
          <ListItem key={title} title={title} />
        ))}
      </List>
      <Pagination page={page} pages={Math.ceil(titles.length / pageSize)} onPageChange={setPage} />
    </>
  );
}

export function ListMoreExample() {
  const [limit, setLimit] = useState(20);
  const page = useQuery(api.requests.page, { limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page); // пока грузится длинный список, на экране прежний

  // Под списком кнопка, поэтому продолжение строкой «Показать ещё», а не само при прокрутке
  return (
    <>
      <List label="Заявки" empty="Заявок пока нет" hasMore={shown?.more ?? false} onLoadMore={() => setLimit(limit + 20)} more="button">
        {shown?.requests.map((request) => (
          <ListItem key={request._id} title={request.title} />
        ))}
      </List>
      <Button onClick={() => toast("Заявки выгружены")}>Выгрузить</Button>
    </>
  );
}

export function LoadMoreExample() {
  const [limit, setLimit] = useState(12);
  const page = useQuery(api.requests.page, { limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page);

  return (
    <>
      <Grid min={240}>
        {shown?.requests.map((request) => (
          <Card key={request._id} title={request.title} />
        ))}
      </Grid>
      <LoadMore hasMore={shown?.more ?? false} onLoad={() => setLimit(limit + 12)} />
    </>
  );
}

export function TableExample() {
  const rows = [
    { id: 1, title: "Ноутбуки для продаж", paid: false, owner: "Анна Орлова", sum: 1248000 },
    { id: 2, title: "Аренда зала", paid: true, owner: "Игорь Смирнов", sum: 86500 },
    { id: 3, title: "Продление лицензий", paid: true, owner: "Марат Галеев", sum: 319900 },
  ];
  return (
    <Table
      label="Счета"
      rows={rows}
      rowKey={(row) => row.id}
      onRowClick={(row) => toast(row.title)}
      columns={[
        { title: "Счёт", cell: (row) => row.title },
        { title: "Оплата", cell: (row) => (row.paid ? <Badge tone="green">Оплачен</Badge> : <Badge>Ждёт</Badge>) },
        { title: "Ответственный", cell: (row) => <Person name={row.owner} />, hideInPanel: true },
        { title: "Сумма", cell: (row) => `${row.sum.toLocaleString("ru-RU")} ₽`, align: "right" },
      ]}
    />
  );
}

export function TableSelectExample() {
  const rows = [
    { id: 1, title: "Ноутбуки для продаж", owner: "Анна Орлова", sum: 1248000 },
    { id: 2, title: "Аренда зала", owner: "Игорь Смирнов", sum: 86500 },
    { id: 3, title: "Продление лицензий", owner: "Марат Галеев", sum: 319900 },
  ];
  const [selected, setSelected] = useState<(string | number)[]>([1, 3]);
  return (
    <Table
      label="Счета"
      rows={rows}
      rowKey={(row) => row.id}
      selected={selected}
      onSelectedChange={setSelected}
      selectedTitle={(count) => `Счетов: ${count}`}
      selectedActions={
        <>
          <IconButton icon="check" label="Оплатить" onClick={() => toast("Счета оплачены", { tone: "success" })} />
          <Menu trigger={<IconButton icon="ellipsis" label="Ещё" />} items={[{ label: "Удалить", icon: "trash-2", tone: "red", onSelect: () => setSelected([]) }]} />
        </>
      }
      columns={[
        { title: "Счёт", cell: (row) => row.title },
        { title: "Ответственный", cell: (row) => <Person name={row.owner} />, hideInPanel: true },
        { title: "Сумма", cell: (row) => `${row.sum.toLocaleString("ru-RU")} ₽`, align: "right" },
      ]}
    />
  );
}

export function TableMoreExample() {
  const [limit, setLimit] = useState(30);
  const page = useQuery(api.requests.page, { limit });
  const [shown, setShown] = useState(page);
  if (page && page !== shown) setShown(page); // пока грузится длинный список, на экране прежний

  // Таблица последним блоком экрана: следующая часть грузится сама, когда конец показался при прокрутке
  return (
    <Table
      label="Заявки"
      rows={shown?.requests}
      rowKey={(request) => request._id}
      hasMore={shown?.more ?? false}
      onLoadMore={() => setLimit(limit + 30)}
      columns={[
        { title: "Заявка", cell: (request) => request.title },
        { title: "Дней", cell: (request) => request.days, align: "right", width: 96 },
      ]}
    />
  );
}

export function BoardExample() {
  const [cards, setCards] = useState([
    { id: 1, title: "Монитор 27 дюймов", status: "new", owner: "Дарья Титова" },
    { id: 2, title: "Доступ к аналитике", status: "work", owner: "Марат Галеев" },
    { id: 3, title: "Пропуск в новый офис", status: "done", owner: "Анна Орлова" },
  ]);
  return (
    <Board
      label="Заявки"
      items={cards}
      columns={[
        { id: "new", title: "Новые", tone: "yellow" },
        { id: "work", title: "В работе", tone: "blue" },
        { id: "done", title: "Готово", tone: "green" },
      ]}
      columnOf={(card) => card.status}
      itemKey={(card) => card.id}
      onMove={(card, status) => setCards(cards.map((one) => (one.id === card.id ? { ...one, status } : one)))}
      card={(card) => <BoardCard title={card.title} end={<Avatar name={card.owner} size={20} />} />}
    />
  );
}

export function BoardCardExample() {
  const people = [{ name: "Анна Орлова" }, { name: "Марат Галеев" }, { name: "Игорь Смирнов" }];
  const cards = [
    { id: "a", column: "new", kind: "Техника", title: "Ноутбуки для отдела продаж", sum: "1 248 000 ₽" },
    { id: "b", column: "work", kind: "Офис", title: "Аренда зала на встречу клиентов", sum: "86 500 ₽" },
  ];
  return (
    <Board
      label="Закупки"
      items={cards}
      columns={[
        { id: "new", title: "Новые", tone: "yellow" },
        { id: "work", title: "В работе", tone: "blue" },
      ]}
      columnOf={(card) => card.column}
      itemKey={(card) => card.id}
      card={({ kind, title, sum }) => (
        <BoardCard badge={<Badge>{kind}</Badge>} title={title} meta={sum} end={<AvatarGroup people={people} />} />
      )}
    />
  );
}

export function CardExample() {
  return (
    <Stack>
      <Card
        title="Переезд в новый офис"
        description="14 декабря"
        actions={
          <Button size="sm" icon="pencil">
            Изменить
          </Button>
        }
      >
        <Text>Подпишите коробки и оставьте их у своего стола до вечера пятницы.</Text>
      </Card>
      <Card
        title="Архив заявок"
        description="Открывается по нажатию на карточку"
        render={<Link to="/archive" />}
      />
      <Card
        title="Бот заявок"
        description="Пишет согласующим о новых заявках"
        back={<Link to="/requests" />}
        footer={
          <>
            <Button variant="ghost" icon="book-open" render={<a href="https://dev.pachca.com/guides/apps" />}>
              Перейти в документацию
            </Button>
            <Button
              variant="ghost"
              icon="trash-2"
              danger
              onClick={async () => {
                if (await confirm({ title: "Удаление бота", text: "Бот перестанет писать согласующим.", confirm: "Удалить", danger: true })) toast("Бот удалён");
              }}
            >
              Удалить бота
            </Button>
          </>
        }
      />
    </Stack>
  );
}

export function SettingsRowExample() {
  const [notify, setNotify] = useState(true);
  const [hour, setHour] = useState("10");
  return (
    <Card title="Уведомления" description="О чём бот пишет сотрудникам">
      <SettingsRow title="Новая заявка" description="Сообщение согласующим, как только она появилась">
        <Switch label="Новая заявка" checked={notify} onChange={setNotify} />
      </SettingsRow>
      <SettingsRow title="Сводка за день">
        <Select
          label="Время сводки"
          value={hour}
          onChange={setHour}
          options={[
            { value: "10", label: "В 10:00" },
            { value: "18", label: "В 18:00" },
          ]}
        />
      </SettingsRow>
    </Card>
  );
}

export function FactsExample() {
  return (
    <Card title="Ноутбуки для отдела продаж">
      <Facts
        items={[
          { label: "Состояние", value: <Badge tone="yellow">Ждёт согласования</Badge> },
          { label: "Автор", value: <Person name="Анна Орлова" /> },
          { label: "Сумма", value: "1 248 000 ₽" },
          { label: "Договор", value: "" },
        ]}
      />
    </Card>
  );
}

export function StatExample() {
  return (
    <Grid>
      <Stat
        label="Открытые заявки"
        value={28}
        hint="на 4 больше, чем вчера"
        trend={[19, 22, 21, 25, 24, 28]}
      />
      <Stat
        label="Бюджет декабря"
        value="62%"
        hint="осталось 1 240 000 ₽"
        progress={{ value: 62, max: 100 }}
      />
      <Stat label="Среднее время ответа" value="3 ч 20 мин" />
    </Grid>
  );
}

export function ProgressExample() {
  return (
    <Card title="Онбординг">
      <Stack gap={8}>
        <Row justify="between">
          <Text>Пройдено шагов</Text>
          <Text tone="muted">12 из 20</Text>
        </Row>
        <Progress label="Пройдено шагов" value={12} max={20} />
      </Stack>
    </Card>
  );
}

export function BadgeExample() {
  return (
    <Row>
      <Badge>Черновик</Badge>
      <Badge tone="yellow">Ждёт</Badge>
      <Badge tone="blue">В работе</Badge>
      <Badge tone="green">Готово</Badge>
      <Badge tone="red">Отказ</Badge>
      <Badge tone="purple">Важно</Badge>
      <Badge size="md">Гость</Badge>
    </Row>
  );
}

export function TagExample() {
  const staff = [
    { id: 1, name: "Анна Орлова", tags: [{ name: "Финансы", color: "#54D169" }, { name: "Москва", color: "#1270E3" }, { name: "Наставник", color: "#FFA84F" }] },
    { id: 2, name: "Марат Галеев", tags: [{ name: "Без_цвета" }, { name: "Design", color: "#8739E5" }] },
  ];
  return (
    <Stack gap={16}>
      <Row gap={8}>
        <Tag color="#1270E3">Вся_компания</Tag>
        <Tag color="#848484">Команда_успеха</Tag>
        <Tag color="#FFA84F">Маркетинг</Tag>
        <Tag tone="green">Найм</Tag>
        <Tag>Без_цвета</Tag>
      </Row>
      <Table
        label="Теги сотрудников"
        rows={staff}
        rowKey={(person) => person.id}
        columns={[
          { title: "Сотрудник", cell: (person) => <Person name={person.name} /> },
          {
            title: "Теги",
            cell: (person) => (
              <>
                {person.tags.map((tag) => (
                  <Tag key={tag.name} {...(tag.color ? { color: tag.color } : {})}>
                    {tag.name}
                  </Tag>
                ))}
              </>
            ),
          },
        ]}
      />
    </Stack>
  );
}

export function CounterExample() {
  return (
    <Row gap={16}>
      <Text as="span">
        На согласовании <Counter value={3} />
      </Text>
      <Text as="span">
        Непрочитанные <Counter value={128} />
      </Text>
      <Text as="span">
        Участники <Counter value={24} tone="muted" />
      </Text>
    </Row>
  );
}

export function DotExample() {
  return (
    <Row gap={16}>
      <Dot tone="green">В сети</Dot>
      <Dot tone="yellow">Нет на месте</Dot>
      <Dot tone="gray">Не в сети</Dot>
      <Dot label="Непрочитано" />
    </Row>
  );
}

export function AvatarExample() {
  return (
    <Row gap={16}>
      <Avatar name="Анна Орлова" size={20} presence="online" />
      <Avatar name="Марат Галеев" size={28} />
      <Avatar name="Дарья Титова" presence="away" />
      <Avatar name="Игорь Смирнов" size={48} />
      <Avatar name="Ольга Серова" size={60} presence="online" />
      <Avatar name="Заявки" shape="square" size={48} />
      <Avatar name="Бот заявок" icon="bot" size={48} />
    </Row>
  );
}

export function AvatarGroupExample() {
  const people = ["Анна Орлова", "Марат Галеев", "Дарья Титова", "Игорь Смирнов", "Ольга Серова"].map(
    (name) => ({ name })
  );
  return (
    <Row gap={24}>
      <AvatarGroup people={people} />
      <AvatarGroup people={people} size={36} max={4} />
    </Row>
  );
}

export function PersonExample() {
  return (
    <Row gap={24}>
      <Person name="Анна Орлова" presence="online" />
      <Person
        name="Дарья Титова"
        presence="away"
        status={{ emoji: "🏖", title: "В отпуске", until: `${addDays(today(), 3)}T18:00` }}
      />
      <Person name="Марат Галеев" description="Системный администратор" />
      <Person name="Ольга Серова" description="Подрядчик" badge={<Badge>Гость</Badge>} />
    </Row>
  );
}

export function EmojiIconExample() {
  return (
    <List label="Виды заявок">
      <ListItem title="Отпуск" description="От недели, с согласованием" start={<EmojiIcon emoji="🌴" />} />
      <ListItem title="Удалённая работа" description="Согласие не нужно" start={<EmojiIcon emoji="🏠" />} />
    </List>
  );
}

export function StepsExample() {
  return (
    <Card title="Ноутбуки для отдела продаж">
      <Steps
        label="Согласование заявки"
        items={[
          {
            title: "Руководитель",
            state: "done",
            person: { name: "Игорь Смирнов" },
            date: "2026-12-01T10:12",
          },
          {
            title: "Бухгалтерия",
            state: "current",
            person: { name: "Анна Орлова" },
            note: "Проверяю, хватает ли бюджета на декабрь",
          },
          { title: "Финансовый директор", state: "waiting", person: { name: "Ольга Серова" } },
          { title: "Оплата", state: "waiting" },
        ]}
      />
    </Card>
  );
}

export function PersonCardExample() {
  return (
    <PersonCard
      person={{
        name: "Анна Орлова",
        nickname: "orlova",
        title: "Бухгалтер",
        presence: "online",
        status: { emoji: "🏖", title: "В отпуске", until: `${addDays(today(), 3)}T18:00` },
        email: "orlova@example.com",
        phone: "+7 900 100-20-30",
        tags: [
          { name: "Финансы", color: "#54D169" },
          { name: "Москва", color: "#1270E3" },
          { name: "Бухгалтерия_и_налоговая_отчётность", color: "#8739E5" },
          { name: "Наставник", color: "#FFA84F" },
          { name: "Офис" },
          { name: "Найм", color: "#E83A30" },
        ],
      }}
      actions={
        <Button
          icon="user-plus"
          onClick={() => toast("Анна Орлова отвечает за заявку", { tone: "success" })}
        >
          Назначить ответственной
        </Button>
      }
    >
      <Person name="Анна Орлова" description="Согласует заявки на технику" />
    </PersonCard>
  );
}
