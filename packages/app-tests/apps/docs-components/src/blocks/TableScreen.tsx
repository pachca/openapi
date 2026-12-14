import { useState } from "react";
import { Badge, Empty, IconButton, Menu, Person, Table, Text, toast, Segments, Toolbar, type TableSort, Select } from "@pachca/app-react/ui";

const OWNERS = ["Анна Орлова", "Игорь Смирнов", "Марат Галеев", "Дарья Титова"];
const THINGS = ["Ноутбуки для продаж", "Аренда зала", "Продление лицензий", "Кофе в офис", "Мониторы", "Печать буклетов"];
const TEAMS = ["Продажи", "Разработка", "Маркетинг", "Офис"];
const STATUSES = { all: "Все", paid: "Оплачен", waiting: "Ждёт" } as const;
// В приложении строки отдаёт функция: отбор, порядок и limit уходят в её аргументы
const INVOICES = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  title: `${THINGS[i % THINGS.length]} № ${i + 1}`,
  owner: OWNERS[i % OWNERS.length]!,
  team: TEAMS[i % TEAMS.length]!,
  due: `${String((i % 28) + 1).padStart(2, "0")}.12.2026`,
  paid: i % 3 !== 0,
  sum: 18000 + ((i * 7919) % 97) * 12500,
}));

const PART = 15;
const choices = (values: string[]) => values.map((value) => ({ value, label: value }));

/**
 * Таблица экраном: строка фильтров и таблица последним блоком. Таблица сама занимает оставшуюся высоту и прокручивается
 * внутри себя: шапка и первый столбец остаются на месте, следующая часть строк грузится при прокрутке. Над строкой всплывают
 * её действия, отмеченные строки получают кнопки в шапке, ширину столбца тянут за край заголовка.
 */
export function TableScreen() {
  const [status, setStatus] = useState<keyof typeof STATUSES>("all");
  const [team, setTeam] = useState("");
  const [owner, setOwner] = useState("");
  const [limit, setLimit] = useState(PART);
  const [sort, setSort] = useState<TableSort>({ by: "id", direction: "asc" });
  const [selected, setSelected] = useState<(string | number)[]>([]);
  const [removed, setRemoved] = useState<(string | number)[]>([]);

  const remove = (ids: (string | number)[]) => {
    setRemoved((list) => [...list, ...ids]);
    setSelected((list) => list.filter((id) => !ids.includes(id)));
  };
  // Новый отбор начинает список с первой части
  const filter = (set: (value: string) => void) => (value: string) => {
    set(value);
    setLimit(PART);
  };
  const rows = INVOICES.filter((row) => !removed.includes(row.id) && (status === "all" || (status === "paid") === row.paid) && (!team || team === row.team) && (!owner || owner === row.owner)).sort((a, b) => {
    const order = sort.by === "sum" ? a.sum - b.sum : sort.by === "title" ? a.title.localeCompare(b.title, "ru") : a.id - b.id;
    return sort.direction === "asc" ? order : -order;
  });

  return (
    <>
      <Toolbar
        actions={
          <Segments
            hideLabel
            label="Оплата"
            value={status}
            onChange={(next) => {
              setStatus(next);
              setLimit(PART);
            }}
            options={STATUSES}
          />
        }
      >
        <Text strong>Счетов: {rows.length}</Text>
        <Select searchable variant="filter" label="Отдел" placeholder="Все отделы" allLabel="Все отделы" value={team} onChange={filter(setTeam)} options={choices(TEAMS)} />
        <Select searchable variant="filter" label="Ответственный" placeholder="Все ответственные" allLabel="Все ответственные" value={owner} onChange={filter(setOwner)} options={choices(OWNERS)} />
      </Toolbar>
      <Table
        ariaLabel="Счета"
        rows={rows.slice(0, limit)}
        rowKey={(row) => row.id}
        empty={<Empty icon="search" title="Ничего не найдено" description="Измените отбор" />}
        onOpen={(row) => toast(`Открыли: ${row.title}`)}
        rowActions={(row) => [
          { label: "Изменить", icon: "edit", onSelect: () => toast(`Изменить: ${row.title}`) },
          { label: "Скопировать ссылку", icon: "link", onSelect: () => toast("Ссылка скопирована", { tone: "success" }) },
          "divider",
          { label: "Удалить", icon: "trash", danger: true, onSelect: () => remove([row.id]) },
        ]}
        selected={selected}
        onSelectedChange={setSelected}
        selectLabel={(row) => `Выбрать ${row.title}`}
        selectedTitle={(count) => `Выбрано: ${count}`}
        selectedActions={
          <>
            <IconButton icon="trash" label="Удалить" onClick={() => remove(selected)} />
            <Menu trigger={<IconButton icon="ellipsis" label="Ещё" />} items={[{ label: "Отметить оплаченными", icon: "check", onSelect: () => toast(`Оплачено счетов: ${selected.length}`) }]} />
          </>
        }
        sort={sort}
        onSortChange={setSort}
        hasMore={limit < rows.length}
        onLoadMore={() => setLimit(limit + PART)}
        columns={[
          { title: "Счёт", cell: (row) => row.title, sortBy: "title", width: 260 },
          { title: "Оплата", cell: (row) => (row.paid ? <Badge tone="green">Оплачен</Badge> : <Badge tone="yellow">Ждёт</Badge>), width: 120 },
          { title: "Ответственный", cell: (row) => <Person name={row.owner} />, hideWhenNarrow: true, width: 200 },
          { title: "Отдел", cell: (row) => row.team, hideWhenNarrow: true, width: 140 },
          { title: "Срок", cell: (row) => row.due, width: 110 },
          { title: "Сумма", cell: (row) => `${row.sum.toLocaleString("ru-RU")} ₽`, align: "right", sortBy: "sum", width: 130 },
        ]}
      />
    </>
  );
}
