import { useState } from "react";
import { Icon, MultiSelect, PeopleSelect, Select, Switch, Segments, Toolbar } from "@pachca/app-react/ui";

const PEOPLE = [
  { id: "1", name: "Анна Орлова" },
  { id: "2", name: "Марат Галеев" },
  { id: "3", name: "Дарья Титова" },
];

/**
 * Строка фильтров над списком или таблицей. Слева по порядку: число записей (`count`), фильтры и выключатель.
 * Списки выбора внутри `Toolbar` сами становятся текстом со стрелкой. Поиск в эту строку не ставят: он стоит в шапке экрана (`search` у `Page` или `head`
 * у `SearchInput`). Справа в `actions` переключатель вида значками. Первая строка фильтров экрана остаётся наверху при прокрутке. В узком окне число записей встаёт отдельной
 * строкой вместе с переключателем, фильтры переносятся под него.
 */
export function FilterBar() {
  const [statuses, setStatuses] = useState<string[]>(["active"]);
  const [sort, setSort] = useState("added");
  const [roles, setRoles] = useState<string[]>([]);
  const [author, setAuthor] = useState("");
  const [away, setAway] = useState(false);
  const [view, setView] = useState<"cards" | "table">("table");

  return (
    <Toolbar
      count="46 участников"
      actions={
        <Segments
          iconOnly
          hideLabel
          label="Вид"
          value={view}
          onChange={setView}
          options={[
            { value: "cards", label: "Карточки", start: <Icon name="grip" /> },
            { value: "table", label: "Таблица", start: <Icon name="menu" /> },
          ]}
        />
      }
    >
      {/* Несколько значений сразу: пока ничего не выбрано, фильтр показывает placeholder */}
      <MultiSelect label="Статус" placeholder="Состояние" value={statuses} onChange={setStatuses} options={{ active: "Активные", blocked: "Деактивированные", invited: "Приглашённые" }} />
      {/* Первый вариант это порядок по умолчанию: с ним фильтр остаётся приглушённым */}
      <Select label="Сортировка" value={sort} onChange={setSort} options={{ added: "По дате добавления", new: "Сначала новые", name: "По алфавиту" }} />
      <MultiSelect label="Роль" placeholder="Роль" value={roles} onChange={setRoles} options={{ owner: "Владелец", admin: "Администратор", user: "Сотрудник" }} />
      <PeopleSelect label="Автор" placeholder="Автор" value={author} onChange={setAuthor} options={PEOPLE} />
      <Switch label="Нет на месте" checked={away} onChange={setAway} />
    </Toolbar>
  );
}
