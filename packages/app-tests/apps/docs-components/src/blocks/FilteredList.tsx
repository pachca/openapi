import { useState } from "react";
import { Avatar, Badge, Button, Empty, List, ListItem, SearchInput, Text, toast, Segments, Toolbar, type Tone } from "@pachca/app-react/ui";

const STATUSES: Record<string, string> = { new: "Новая", doing: "В работе", done: "Готово" };
const TONES: Record<string, Tone> = { new: "yellow", doing: "blue", done: "green" };
const OWNERS = ["Анна Орлова", "Марат Галеев", "Дарья Титова", "Игорь Смирнов"];
const TITLES = ["Монитор 27 дюймов", "Доступ к аналитике", "Пропуск в новый офис", "Ноутбуки для продаж"];
// В приложении это ответ useQuery: пока он undefined, список сам рисует заготовки строк
const REQUESTS = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1,
  title: TITLES[i % TITLES.length]!,
  status: ["new", "doing", "done"][i % 3]!,
  owner: OWNERS[i % OWNERS.length]!,
  sum: 12000 + i * 7300,
}));

const PART = 8;

/**
 * Список с фильтром: поиск раздела стоит в шапке экрана (`head` у `SearchInput`), под шапкой строка с числом записей и
 * отбором слева и главной кнопкой справа, ниже записи. `Toolbar` первым на экране остаётся наверху, пока список
 * прокручивается. Список стоит последним, поэтому продолжение грузит сам, когда его конец показался. В узком окне поиск
 * занимает строку под вкладками шапки.
 */
export function FilteredList() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [limit, setLimit] = useState(PART);
  const shown = REQUESTS.filter((request) => (status === "all" || request.status === status) && request.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <>
      {/* На сером фоне экрана поиск не ставят: он рисуется в шапке, между вкладками и кнопками */}
      <SearchInput head ariaLabel="Поиск заявок" placeholder="Поиск заявок…" value={query} onChange={setQuery} />
      <Toolbar
        actions={
          <Button variant="primary" icon="plus" onClick={() => toast("Открыли форму заявки")}>
            Заявка
          </Button>
        }
      >
        <Text strong>Заявок: {shown.length}</Text>
        <Segments
          hideLabel
          label="Статус"
          value={status}
          onChange={(next) => {
            setStatus(next);
            setLimit(PART);
          }}
          options={{ all: "Все", ...STATUSES }}
        />
      </Toolbar>
      <List
        ariaLabel="Заявки"
        empty={query || status !== "all" ? <Empty icon="search" title="Ничего не найдено" description="Измените запрос или отбор" /> : <Empty icon="list" title="Заявок пока нет" description="Добавьте первую, её увидят все сотрудники" />}
        hasMore={shown.length > limit}
        onLoadMore={() => setLimit(limit + PART)}
      >
        {shown.slice(0, limit).map((request) => (
          <ListItem
            key={request.id}
            start={<Avatar name={request.owner} />}
            title={request.title}
            badge={<Badge tone={TONES[request.status]}>{STATUSES[request.status]}</Badge>}
            description={request.owner}
            meta={`${request.sum.toLocaleString("ru-RU")} ₽`}
            onClick={() => toast(`Открыли: ${request.title}`)}
          />
        ))}
      </List>
    </>
  );
}
