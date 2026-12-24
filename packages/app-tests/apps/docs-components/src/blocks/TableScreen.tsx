import { useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk/server";
import { Badge, confirm, Empty, IconButton, Menu, Person, plural, Table, toast, Toolbar, type TableSort, Select } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

const OWNERS = ["Анна Орлова", "Игорь Смирнов", "Марат Галеев", "Дарья Титова"];
const TEAMS = ["Продажи", "Разработка", "Маркетинг", "Офис"];
const STATUSES = { all: "Любая оплата", paid: "Оплачен", waiting: "Ждёт оплаты" } as const;
const choices = (values: string[]) => values.map((value) => ({ value, label: value }));

/**
 * Таблица экраном: строка фильтров и таблица последним блоком. Таблица сама занимает оставшуюся высоту и прокручивается
 * внутри себя: шапка и первый столбец остаются на месте. Строки приходят страницами из `usePaginatedQuery`, следующая
 * грузится при прокрутке. Отбор и порядок уходят в аргументы функции, поэтому верны для всех строк, а не только для
 * загруженных. Над строкой всплывают её действия, отмеченные строки получают кнопки в шапке, ширину столбца тянут за край
 * заголовка.
 */
export function TableScreen() {
  const [status, setStatus] = useState<keyof typeof STATUSES>("all");
  const [team, setTeam] = useState("");
  const [owner, setOwner] = useState("");
  const [sort, setSort] = useState<TableSort>();
  const [selected, setSelected] = useState<(string | number)[]>([]);

  // api.invoices это функции примера, они показаны под блоком на https://dev.pachca.com/guides/apps/blocks.md: поставьте свои.
  // С новым отбором и порядком таблица сама начинается с первой страницы
  const filter = { paid: status === "all" ? undefined : status === "paid", team: team || undefined, owner: owner || undefined };
  const invoices = usePaginatedQuery(api.invoices.page, { ...filter, sort }, { initialNumItems: 30 });
  const found = useQuery(api.invoices.count, filter);
  // Пока считается новое число, стоит прежнее, и строка фильтров не дёргается
  const [count, setCount] = useState(found);
  if (found !== undefined && found !== count) setCount(found);

  const removeInvoices = useMutation(api.invoices.remove);
  const remove = async (ids: (string | number)[]) => {
    if (!(await confirm({ title: ids.length > 1 ? "Удаление счетов" : "Удаление счёта", text: "Действие нельзя отменить.", confirm: "Удалить", danger: true }))) return;
    await removeInvoices({ ids: ids as Id<"invoices">[] });
    setSelected((list) => list.filter((id) => !ids.includes(id)));
  };

  return (
    <>
      <Toolbar count={count !== undefined && plural(count, "счёт", "счёта", "счетов")}>
        {/* Рядом выпадающие фильтры: оплата тоже выпадающим списком, первым вариантом «Любая оплата» */}
        <Select label="Оплата" value={status} onChange={setStatus} options={STATUSES} />
        <Select searchable label="Отдел" placeholder="Все отделы" allLabel="Все отделы" value={team} onChange={setTeam} options={choices(TEAMS)} />
        <Select searchable label="Ответственный" placeholder="Все ответственные" allLabel="Все ответственные" value={owner} onChange={setOwner} options={choices(OWNERS)} />
      </Toolbar>
      <Table
        ariaLabel="Счета"
        rows={invoices.results}
        rowKey={(row) => row._id}
        empty={<Empty icon="search" title="Ничего не найдено" description="Измените отбор" />}
        onOpen={(row) => toast(`Открыли: ${row.title}`)}
        rowActions={(row) => [
          { label: "Изменить", icon: "edit", onSelect: () => toast(`Изменить: ${row.title}`) },
          { label: "Скопировать ссылку", icon: "link", onSelect: () => toast("Ссылка скопирована", { tone: "success" }) },
          "divider",
          { label: "Удалить", icon: "trash", danger: true, onSelect: () => remove([row._id]) },
        ]}
        selected={selected}
        onSelectedChange={setSelected}
        selectLabel={(row) => `Выбрать ${row.title}`}
        selectedTitle={(count) => plural(count, "счёт", "счёта", "счетов")}
        selectedActions={
          <>
            <IconButton icon="trash" label="Удалить" onClick={() => remove(selected)} />
            <Menu items={[{ label: "Отметить оплаченными", icon: "check", onSelect: () => toast(`Оплачено счетов: ${selected.length}`) }]} />
          </>
        }
        sort={sort}
        onSortChange={setSort}
        hasMore={invoices.hasMore}
        onLoadMore={invoices.loadMore}
        columns={[
          { title: "Счёт", cell: (row) => row.title, sortBy: "title", width: 260 },
          { title: "Оплата", cell: (row) => (row.paid ? <Badge tone="green">Оплачен</Badge> : <Badge tone="yellow">Ждёт</Badge>), width: 120 },
          { title: "Ответственный", cell: (row) => <Person name={row.owner} />, hideWhenNarrow: true, width: 200 },
          { title: "Отдел", cell: (row) => row.team, hideWhenNarrow: true, width: 140 },
          { title: "Срок", cell: (row) => row.due.split("-").reverse().join("."), width: 110 },
          { title: "Сумма", cell: (row) => `${row.sum.toLocaleString("ru-RU")} ₽`, align: "right", sortBy: "sum", width: 130 },
        ]}
      />
    </>
  );
}
