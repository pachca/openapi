import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, AvatarGroup, Badge, Button, Card, Empty, Grid, Loading, Page, Row, Tabs, Text, WhiteboardPreview, type WhiteboardItem } from "@pachca/app-react/ui";
import { Link } from "@tanstack/react-router";
import { api } from "../../_generated/api";
import { count } from "../../shared/words";
import { ago, useNow } from "../time";
import { BoardForm } from "./BoardForm";

type Tab = "all" | "mine";
type Item = NonNullable<(typeof api.boards.list)["_return"]>[number];

/** Доска на карточке: название, кто и когда её менял, миниатюра и участники. */
function BoardCard({ board, now }: { board: Item; now: number }) {
  return (
    <Card
      title={board.title}
      description={
        <Text as="span" tone="muted" size="sm" lines={1}>
          {[board.mine ? "Ваша доска" : board.author, ago(board.touched, now)].join(" · ")}
        </Text>
      }
      render={<Link to="/boards/$id" params={{ id: String(board.id) }} />}
    >
      <WhiteboardPreview items={board.thumb as WhiteboardItem[]} />
      <Row justify="between" gap={8} wrap={false}>
        <Row gap={8} wrap={false}>
          {board.faces.length > 0 && <AvatarGroup people={board.faces} max={3} size={20} />}
          <Text tone="muted" size="sm" lines={1}>
            {board.count > 0 ? count(board.count, "элемент", "элемента", "элементов") : "Пока пустая"}
          </Text>
        </Row>
        {board.locked && (
          <Badge tone="gray" icon="lock">
            Только просмотр
          </Badge>
        )}
      </Row>
    </Card>
  );
}

export function BoardsScreen() {
  const boardsResult = useQuery(api.boards.list);
  const [tab, setTab] = useState<Tab>("all");
  const [creating, setCreating] = useState(false);
  const now = useNow();
  if (boardsResult && boardsResult.isErr()) return <ErrorScreen error={boardsResult.error} />;
  const boards = boardsResult?.value;
  const shown = tab === "all" ? (boards ?? []) : (boards?.filter((board) => board.mine) ?? []);

  const create = (
    <Button variant="primary" narrowIcon="plus" onClick={() => setCreating(true)}>
      Новая доска
    </Button>
  );

  return (
    <Page
      title="Доски"
      tabs={
        <Tabs
          ariaLabel="Какие доски показать"
          value={tab}
          onChange={setTab}
          items={[
            { value: "all", label: "Все" },
            { value: "mine", label: "Мои" },
          ]}
        />
      }
      actions={create}
    >
      {boards === undefined ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty
          icon="sticky-note"
          title={tab === "all" ? "Досок пока нет" : "Вы ещё не создавали досок"}
          description="На доске собирают идеи на стикерах, голосуют штампами, рисуют схемы и проводят ретроспективы"
          actions={create}
        />
      ) : (
        <Grid min={280}>
          {shown.map((board) => (
            <BoardCard key={board.id} board={board} now={now} />
          ))}
        </Grid>
      )}
      {creating && <BoardForm onClose={() => setCreating(false)} />}
    </Page>
  );
}
