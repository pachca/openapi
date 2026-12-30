import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Menu, Page, Whiteboard, applyWhiteboardChanges, confirm, toast, type WhiteboardChange, type WhiteboardCommentChange, type WhiteboardItem } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk/server";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { api } from "../../_generated/api";
import { LIMITS } from "../../shared/limits";
import { TEMPLATES } from "../templates";
import { BoardForm } from "./BoardForm";
import { Results } from "./Results";
import { Share } from "./Share";

export function BoardScreen() {
  const id = Number(useParams({ from: "/boards/$id" }).id) as Id<"boards">;
  const boardResult = useQuery(api.boards.get, { id });
  const board = boardResult?.isOk() ? boardResult.value : undefined;
  // Запрос живой: стикер коллеги появляется сам, как только он его отпустил
  const itemsResult = useQuery(api.items.list, { board: id });
  const items = itemsResult?.isOk() ? itemsResult.value : undefined;
  const update = useMutation(api.boards.update);
  const remove = useMutation(api.boards.remove);
  // Своё действие видно сразу, сервер подтвердит его настоящим списком
  const apply = useMutation(api.items.apply).withOptimisticUpdate((store, args) => {
    const all = store.getQuery(api.items.list, { board: id });
    if (all) store.setQuery(api.items.list, { board: id }, applyWhiteboardChanges(all as WhiteboardItem[], args.changes as WhiteboardChange[]) as typeof all);
  });
  // Комментарии: ветки с метками на доске. Их пишут и на доске, закрытой для правок
  const commentsResult = useQuery(api.comments.list, { board: id });
  const comments = commentsResult?.isOk() ? commentsResult.value : undefined;
  const comment = useMutation(api.comments.change);
  const navigate = useNavigate();
  const [sharing, setSharing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [results, setResults] = useState(false);

  // Участники: все, чьи элементы лежат на доске
  const people = useMemo(() => [...new Map((items ?? []).map((item) => [item.author.name, item.author])).values()], [items]);

  // Большое действие, шаблон или перенос половины доски, уходит порциями по сотне изменений: столько мутация успевает применить
  if (boardResult && boardResult.isErr()) return <ErrorScreen error={boardResult.error} />;
  if (itemsResult && itemsResult.isErr()) return <ErrorScreen error={itemsResult.error} />;
  if (commentsResult && commentsResult.isErr()) return <ErrorScreen error={commentsResult.error} />;
  const change = async (changes: WhiteboardChange[]) => {
    for (let at = 0; at < changes.length; at += LIMITS.batch) {
      const result = await apply({ board: id, changes: changes.slice(at, at + LIMITS.batch) });
      if (result.isErr()) return result;
    }
  };

  const lock = async (locked: boolean) => {
    const updateResult = await update({ id, locked });
    if (updateResult.isErr()) return updateResult;
    toast(locked ? "Доска закрыта для правок" : "Доску снова можно менять", { tone: "success" });
  };
  const erase = async () => {
    if (!(await confirm({ title: "Удалить доску?", text: "Стикеры, рисунки и голоса пропадут у всех без возможности вернуть.", confirm: "Удалить", danger: true }))) return;
    await navigate({ to: "/" });
    return remove({ id });
  };

  return (
    <Page
      title={board?.title ?? "Доска"}
      back={<Link to="/" />}
      actions={
        board && (
          <>
            <Button narrowIcon="send" onClick={() => setSharing(true)}>
              Отправить в чат
            </Button>
            <Menu
              label="Что ещё сделать с доской"
              trigger={<Button narrowIcon="ellipsis">Ещё</Button>}
              items={[
                { label: "Итоги голосования", icon: "chart-column", onSelect: () => setResults(true) },
                ...(board.canManage
                  ? [
                      { label: "Переименовать", icon: "edit" as const, onSelect: () => setRenaming(true) },
                      board.locked ? { label: "Открыть для правок", icon: "lock-open" as const, onSelect: () => lock(false) } : { label: "Закрыть для правок", icon: "lock" as const, onSelect: () => lock(true) },
                      "divider" as const,
                      { label: "Удалить", icon: "trash" as const, danger: true, onSelect: erase },
                    ]
                  : []),
              ]}
            />
          </>
        )
      }
    >
      <Whiteboard
        ariaLabel={board?.title ?? "Доска"}
        items={board ? (items as WhiteboardItem[] | undefined) : undefined}
        onChange={board && !board.locked ? change : undefined}
        me={board?.me}
        templates={TEMPLATES}
        people={people}
        // Файл уходит в хранилище приложения, на доску встаёт его ключ. Адрес для показа выдаёт items.list
        onUpload={(file) => pachca.files.upload(api.items.upload, file)}
        comments={comments}
        onComment={board ? (change: WhiteboardCommentChange) => comment({ board: id, change }) : undefined}
      />
      {board && sharing && <Share id={id} link={board.link} onClose={() => setSharing(false)} />}
      {board && renaming && <BoardForm board={board} onClose={() => setRenaming(false)} />}
      {results && items && <Results items={items as WhiteboardItem[]} onClose={() => setResults(false)} />}
    </Page>
  );
}
