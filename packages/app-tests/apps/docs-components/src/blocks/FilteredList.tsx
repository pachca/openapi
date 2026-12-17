import { useState } from "react";
import { Avatar, Badge, Button, Empty, List, ListItem, Page, plural, SearchInput, toast, Segments, Toolbar, type Tone } from "@pachca/app-react/ui";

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
 * Список с фильтром: в шапке экрана поиск и главная кнопка, под шапкой строка с числом записей слева и отбором справа,
 * ниже записи. `Toolbar` первым на экране остаётся наверху, пока список прокручивается. Список стоит последним, поэтому
 * продолжение грузит сам, когда его конец показался. В узком окне кнопка в шапке становится значком. Если у приложения
 * есть разделы, их общий `Page` уже стоит в корне: кнопка уходит в его `actions`, а здесь вместо `Page` остаётся
 * `<SearchInput head />`, он встаёт в ту же шапку.
 */
export function FilteredList() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [limit, setLimit] = useState(PART);
  const shown = REQUESTS.filter((request) => (status === "all" || request.status === status) && request.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Page
      search={<SearchInput ariaLabel="Поиск заявок" value={query} onChange={setQuery} />}
      actions={
        <Button variant="primary" icon="plus" onClick={() => toast("Открыли форму заявки")}>
          Заявка
        </Button>
      }
    >
      <Toolbar
        count={plural(shown.length, "заявка", "заявки", "заявок")}
        actions={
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
        }
      />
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
    </Page>
  );
}
