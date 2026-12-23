import { useQuery } from "@pachca/app-react";
import { Badge, Empty, Heading, List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

const STATES: Record<string, { label: string; tone: "blue" | "green" | "red" | "gray" }> = {
  working: { label: "Проверяет", tone: "blue" },
  done: { label: "Готово", tone: "green" },
  failed: { label: "Не получилось", tone: "red" },
  skipped: { label: "Есть новый коммит", tone: "gray" },
};

/** Последние ревью. Готовое открывается в GitHub. */
export function Reviews() {
  const reviews = useQuery(api.reviews.list);
  return (
    <>
      <Heading>Ревью кода</Heading>
      <List ariaLabel="Ревью кода" empty={<Empty title="Ревью пока нет" description="Они появятся, когда в репозитории откроют запрос на слияние" />}>
        {reviews?.map(({ _id, pr, title, sha, state, url, tokens }) => {
          const { label, tone } = STATES[state] ?? STATES.failed!;
          return (
            <ListItem
              key={_id}
              title={title}
              description={`#${pr}, коммит ${sha.slice(0, 7)}, токенов ${tokens.toLocaleString("ru")}`}
              meta={<Badge tone={tone}>{label}</Badge>}
              render={url ? <a href={url} target="_blank" rel="noreferrer" /> : undefined}
            />
          );
        })}
      </List>
    </>
  );
}
