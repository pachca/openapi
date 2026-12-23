import { useEffect, useState } from "react";
import { usePaginatedQuery, useQuery } from "@pachca/app-react";
import { Avatar, Badge, Button, Empty, List, ListItem, Page, plural, SearchInput, toast, Segments, Toolbar, type Tone } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

const STATUSES: Record<string, string> = { new: "Новая", doing: "В работе", done: "Готово" };
const TONES: Record<string, Tone> = { new: "yellow", doing: "blue", done: "green" };

/**
 * Список с фильтром: в шапке экрана поиск и главная кнопка, под шапкой строка с числом записей и отбором слева,
 * ниже записи. `Toolbar` первым на экране остаётся наверху, пока список прокручивается. Записи приходят страницами из
 * `usePaginatedQuery`, а отбор и поиск уходят в аргументы функции. Список стоит последним, поэтому следующую страницу
 * грузит сам, когда его конец показался. В узком окне кнопка в шапке становится значком. Если у приложения есть разделы,
 * их общий `Page` уже стоит в корне: кнопка уходит в его `actions`, а здесь вместо `Page` остаётся
 * `<SearchInput head />`, он встаёт в ту же шапку.
 */
export function FilteredList() {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  // Ищет функция, поэтому запрос уходит после паузы в наборе, а не на каждую букву
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  // api.tickets это функции примера, они показаны под блоком на https://dev.pachca.com/guides/apps/blocks.md: поставьте свои.
  // С новым отбором список сам начинается с первой страницы
  const filter = { status: status === "all" ? undefined : status, search };
  const requests = usePaginatedQuery(api.tickets.page, filter, { initialNumItems: 20 });
  const found = useQuery(api.tickets.count, filter);
  // Пока считается новое число, стоит прежнее, и строка фильтров не дёргается
  const [count, setCount] = useState(found);
  if (found !== undefined && found !== count) setCount(found);

  return (
    <Page
      search={<SearchInput ariaLabel="Поиск заявок" value={text} onChange={setText} />}
      actions={
        <Button variant="primary" icon="plus" onClick={() => toast("Открыли форму заявки")}>
          Заявка
        </Button>
      }
    >
      <Toolbar count={count !== undefined && plural(count, "заявка", "заявки", "заявок")}>
        <Segments hideLabel label="Статус" value={status} onChange={setStatus} options={{ all: "Все", ...STATUSES }} />
      </Toolbar>
      <List
        ariaLabel="Заявки"
        empty={search || status !== "all" ? <Empty icon="search" title="Ничего не найдено" description="Измените запрос или отбор" /> : <Empty icon="list" title="Заявок пока нет" description="Добавьте первую, её увидят все сотрудники" />}
        hasMore={requests.hasMore}
        onLoadMore={requests.loadMore}
      >
        {requests.results?.map((request) => (
          <ListItem
            key={request._id}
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
