import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import {
  addDays,
  Avatar,
  AvatarGroup,
  Badge,
  Board,
  BoardCard,
  Button,
  Card,
  confirm,
  Counter,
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
  plural,
  Poll,
  Progress,
  Row,
  Select,
  SettingsRow,
  Sheet,
  Stack,
  Stat,
  Steps,
  Switch,
  Table,
  Tag,
  Text,
  toast,
  today,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function ListExample() {
  const [people, setPeople] = useState(["Анна Орлова", "Марат Галеев", "Дарья Титова"]);
  return (
    <List ariaLabel="Кто дежурит" empty={<Empty icon="users" title="Дежурных пока нет" />}>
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
    <List ariaLabel="Заявки">
      <ListItem
        title="Монитор 27 дюймов"
        badge={<Badge tone="yellow">Ждёт</Badge>}
        description="Дарья Титова"
        meta="до 10 декабря"
        start={<EmojiIcon emoji="🖥️" />}
        end={<Button>Согласовать</Button>}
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
  const titles = Array.from({ length: 60 }, (_, index) => `Заявка № ${index + 1}`);
  const pageSize = 5;
  const [page, setPage] = useState(1);
  return (
    <>
      <List ariaLabel="Заявки">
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
  const pageResult = useQuery(api.requests.page, { limit });

  // Под списком кнопка, поэтому продолжение строкой «Показать ещё», а не само при прокрутке
  if (pageResult && pageResult.isErr()) return <ErrorScreen error={pageResult.error} />;
  const page = pageResult?.value;
  return (
    <>
      <List ariaLabel="Заявки" empty="Заявок пока нет" hasMore={page?.more} onLoadMore={() => setLimit(limit + 20)} more="button">
        {page?.requests.map((request) => (
          <ListItem key={request._id} title={request.title} />
        ))}
      </List>
      <Button onClick={() => toast("Заявки выгружены")}>Выгрузить</Button>
    </>
  );
}

export function LoadMoreExample() {
  const [limit, setLimit] = useState(12);
  const pageResult = useQuery(api.requests.page, { limit });
  const page = pageResult?.isOk() ? pageResult.value : undefined;
  // Сетку рисует экран: пока грузится следующая часть, в ней прежняя, иначе экран станет короче и прокрутка уедет вверх
  const [shown, setShown] = useState(page);
  if (pageResult && pageResult.isErr()) return <ErrorScreen error={pageResult.error} />;
  if (page && page !== shown) setShown(page);

  return (
    <>
      <Grid min={240}>
        {shown?.requests.map((request) => (
          <Card key={request._id} title={request.title} />
        ))}
      </Grid>
      <LoadMore hasMore={shown?.more ?? false} onLoadMore={() => setLimit(limit + 12)} />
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
      ariaLabel="Счета"
      rows={rows}
      rowKey={(row) => row.id}
      onOpen={(row) => toast(row.title)}
      columns={[
        { title: "Счёт", cell: (row) => row.title },
        { title: "Оплата", cell: (row) => (row.paid ? <Badge tone="green">Оплачен</Badge> : <Badge>Ждёт</Badge>) },
        { title: "Ответственный", cell: (row) => <Person name={row.owner} />, hideWhenNarrow: true },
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
      ariaLabel="Счета"
      rows={rows}
      rowKey={(row) => row.id}
      selected={selected}
      onSelectedChange={setSelected}
      selectedTitle={(count) => plural(count, "счёт", "счёта", "счетов")}
      selectedActions={
        <>
          <IconButton icon="trash" label="Удалить" onClick={() => setSelected([])} />
          <Menu items={[{ label: "Оплатить", icon: "check", onSelect: () => toast("Счета оплачены", { tone: "success" }) }]} />
        </>
      }
      columns={[
        { title: "Счёт", cell: (row) => row.title },
        { title: "Ответственный", cell: (row) => <Person name={row.owner} />, hideWhenNarrow: true },
        { title: "Сумма", cell: (row) => `${row.sum.toLocaleString("ru-RU")} ₽`, align: "right" },
      ]}
    />
  );
}

export function TableMoreExample() {
  const [limit, setLimit] = useState(30);
  const pageResult = useQuery(api.requests.page, { limit });

  // Таблица последним блоком экрана: следующая часть грузится сама, когда конец показался при прокрутке
  if (pageResult && pageResult.isErr()) return <ErrorScreen error={pageResult.error} />;
  const page = pageResult?.value;
  return (
    <Table
      ariaLabel="Заявки"
      rows={page?.requests}
      rowKey={(request) => request._id}
      hasMore={page?.more}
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
      ariaLabel="Заявки"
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
      ariaLabel="Закупки"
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
          <Button icon="edit">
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
        footer={
          <>
            <Button icon="book-open" href="https://dev.pachca.com/guides/apps">
              Перейти в документацию
            </Button>
            <Button
              variant="ghost"
              icon="trash"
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
  const [open, setOpen] = useState(false);
  // Поля записи живут в её панели, а не карточкой на странице
  return (
    <>
      <Button onClick={() => setOpen(true)}>Открыть заявку</Button>
      {open && (
        <Sheet title="Заявка" heading="Ноутбуки для отдела продаж" onClose={() => setOpen(false)}>
          <Facts
            items={[
              { label: "Состояние", icon: "circle-check", value: <Badge tone="yellow">Ждёт согласования</Badge> },
              { label: "Сумма", icon: "banknote", value: "1 248 000 ₽" },
              { label: "Автор", value: <Person name="Анна Орлова" /> },
              { label: "Договор", value: "" },
            ]}
          />
        </Sheet>
      )}
    </>
  );
}

export function StatExample() {
  // У каждого показателя свой вид графика, а сетка одна: числа, низ графиков и нижние строки стоят на одной линии
  return (
    <Grid>
      <Stat
        label="Открытые заявки"
        value={28}
        trend={[19, 22, 21, 25, 24, 28]}
        change={{ value: 17, label: "к прошлой неделе", better: "down" }}
        info="Заявки, которые ещё никто не закрыл"
      />
      <Stat label="Новые клиенты" value={64} bars={[6, 9, 7, 11, 8, 10, 13]} barsTone="green" change={{ value: 12, label: "к прошлой неделе", better: "up" }} />
      <Stat label="Бюджет декабря" value="62%" aside="осталось 1 240 000 ₽" progress={{ value: 62, max: 100 }} />
      <Stat label="Просрочено" value={3} aside="из 11 открытых" progress={{ value: 3, max: 11, segments: true, tone: "red" }} />
      <Stat
        label="Задачи по этапам"
        parts={[
          { label: "В планах", value: 6, tone: "gray" },
          { label: "В работе", value: 5, tone: "blue" },
          { label: "Готово", value: 17, tone: "green" },
        ]}
      />
      <Stat
        label="Сделки по этапам"
        aside="в работе"
        partsAs="bar"
        parts={[
          { label: "Новые", value: 12 },
          { label: "Предложение", value: 7 },
          { label: "Договор", value: 4 },
        ]}
      />
      <Stat label="План продаж" value="1 285 000 ₽" aside="из 1 800 000 ₽" goal={{ value: 1285, max: 1800, tone: "green" }} change={{ value: 8, label: "к ноябрю", better: "up" }} />
      <Stat label="Среднее время ответа" value="3 ч 20 мин" aside="цель 4 ч" change={{ value: -12.5, label: "к ноябрю", better: "down" }} />
      <Stat label="Индекс удовлетворённости" value="4,3 из 5" goal={{ value: 4.3, max: 5, shape: "half", tone: "yellow" }} change={{ value: 5, label: "к прошлому кварталу", better: "up" }} />
      <Stat
        label="Задачи спринта"
        value="12 из 20"
        people={[{ name: "Анна Смирнова" }, { name: "Лев Ковалёв" }, { name: "Мария Белова" }, { name: "Тимур Галиев" }, { name: "Ольга Демидова" }]}
        progress={{ value: 12, max: 20, tone: "green" }}
      />
      {/* График справа от числа: плашка ниже и плотнее */}
      <Stat label="Выручка" value="1,26 млн ₽" trend={[14, 18, 16, 21, 19, 24, 27]} trendTone="green" chartPlace="side" change={{ value: 12, label: "к прошлому месяцу", better: "up" }} />
      <Stat label="Заказы" value={6432} bars={[5, 7, 6, 9, 8, 7, 11]} chartPlace="side" change={{ value: -1.8, label: "к прошлому месяцу", better: "up" }} />
      <Stat label="Отказы" value={56} aside="0,2% вызовов" trend={[9, 7, 8, 6, 12, 7, 6]} trendTone="red" chartPlace="side" change={{ value: 12, better: "down" }} />
      <Stat label="Активные сотрудники" value={173} bars={[150, 154, 158, 161, 166, 170, 173]} barsTone="purple" chartPlace="side" change={{ value: 4, label: "к прошлой неделе", better: "up" }} />
    </Grid>
  );
}

export function ProgressExample() {
  return (
    <Card title="Онбординг">
      <Progress label="Пройдено шагов" value={12} max={20} />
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
        ariaLabel="Теги сотрудников"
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
    <List ariaLabel="Виды заявок">
      <ListItem title="Отпуск" description="От недели, с согласованием" start={<EmojiIcon emoji="🌴" />} />
      <ListItem title="Удалённая работа" description="Согласие не нужно" start={<EmojiIcon emoji="🏠" />} />
    </List>
  );
}

export function StepsExample() {
  return (
    <Card title="Ноутбуки для отдела продаж">
      <Steps
        ariaLabel="Согласование заявки"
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
      trigger={<Person name="Анна Орлова" description="Согласует заявки на технику" />}
    />
  );
}

export function PollExample() {
  const [mine, setMine] = useState<"stock" | "reports" | "access">("stock");
  const votes = { stock: 5, reports: 3, access: 1 };
  const voters = ["Анна Орлова", "Марат Галеев", "Дарья Титова", "Игорь Смирнов", "Ольга Сергеева"];
  const option = (value: keyof typeof votes, label: string) => ({
    value,
    label,
    votes: votes[value] + (mine === value ? 1 : 0),
    voters: voters.slice(0, votes[value]).map((name) => ({ name })),
  });
  return (
    <Poll
      ariaLabel="Что делаем первым"
      value={mine}
      onChange={setMine}
      options={[option("stock", "Учёт на складе"), option("reports", "Отчёты по отделам за месяц и за квартал"), option("access", "Заявки на доступ")]}
    />
  );
}
