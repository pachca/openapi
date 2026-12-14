import { BarList, Dialog, Empty, Heading, Stack, whiteboardVotes, type WhiteboardItem } from "@pachca/app-react/ui";

interface Props {
  items: readonly WhiteboardItem[];
  onClose: () => void;
}

/** Первая строка стикера: в списке итогов длинная идея читается по началу. */
const head = (value: string): string => value.trim().split("\n")[0] ?? "";

/**
 * Итоги голосования: стикеры каждой области по числу штампов. Голос это штамп, середина которого лежит на стикере,
 * поэтому считать ничего отдельно не нужно: что видно на доске, то и в итогах.
 */
export function Results({ items, onClose }: Props) {
  const types = new Map(items.map((item) => [item.id, item.type]));
  // Стикер попадает в итоги с текстом, фигура только с голосами: блоки схемы итогам не нужны
  const counted = (rows: ReturnType<typeof whiteboardVotes>) => rows.filter((row) => head(row.text) && (types.get(row.id) === "note" || row.votes > 0));
  const groups = items
    .filter((item) => item.type === "section")
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .map((section) => ({ id: section.id, title: section.text || "Область", rows: counted(whiteboardVotes(items, section)) }))
    .filter((group) => group.rows.length > 0);
  const grouped = new Set(groups.flatMap((group) => group.rows.map((row) => row.id)));
  const rest = counted(whiteboardVotes(items)).filter((row) => !grouped.has(row.id));
  if (rest.length > 0) groups.push({ id: "", title: groups.length > 0 ? "Вне областей" : "Стикеры", rows: rest });
  const total = groups.reduce((sum, group) => sum + group.rows.reduce((votes, row) => votes + row.votes, 0), 0);

  return (
    <Dialog title="Итоги голосования" onClose={onClose}>
      {total === 0 ? (
        <Empty icon="stamp" title="Голосов пока нет" description="Возьмите штамп на панели инструментов и поставьте его на стикер: каждый штамп считается голосом" />
      ) : (
        groups.map((group) => {
          const best = group.rows[0]?.votes ?? 0;
          return (
            <Stack key={group.id} gap={8}>
              <Heading level={3}>{group.title}</Heading>
              <BarList
                ariaLabel={`${group.title}: стикеры по числу голосов`}
                max={8}
                items={group.rows.map((row) => {
                  const won = best > 0 && row.votes === best;
                  return { label: head(row.text), value: row.votes, icon: won ? ("trophy" as const) : undefined, tone: won ? ("yellow" as const) : ("gray" as const) };
                })}
              />
            </Stack>
          );
        })
      )}
    </Dialog>
  );
}
