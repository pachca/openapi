import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { ErrorScreen, Avatar, Board, BoardCard, Button, Empty, Loading, Page, Badge, SearchInput, Segments, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { CATEGORIES, type Stage } from "../../shared/board";
import { rubles } from "../money";
import { useMe } from "../useMe";
import { Details } from "./Details";
import { NewRequest } from "./RequestForm";
import { StageForm, SettingsDialog, useStageMenu } from "./Stages";

export function BoardScreen() {
  const meResult = useMe();
  const [author, setAuthor] = useState("all");
  const [search, setSearch] = useState("");
  const boardResult = useQuery(api.requests.board);
  const board = boardResult?.isOk() ? boardResult.value : undefined;
  const requests = board?.requests;
  const editor = board?.editor ?? false; // в аудитории «Редакторы этапов»: ему кнопка «Настройки» и меню колонок
  // Карточка переезжает сразу. Если сервер откажет, она вернётся на место сама
  const move = useMutation(api.requests.move).withOptimisticUpdate((store, { id, status }) => {
    const all = store.getQuery(api.requests.board, {});
    if (all) store.setQuery(api.requests.board, {}, { ...all, requests: all.requests.map((r) => (r._id === id ? { ...r, status } : r)) });
  });
  const [adding, setAdding] = useState<{ stage?: Stage }>(); // окно новой заявки и этап, куда её добавляют (без него первый)
  const [stagesOpen, setStagesOpen] = useState(false);
  const [editing, setEditing] = useState<Stage>(); // окно «Изменить» из меню колонки
  const stageMenu = useStageMenu((stage) => setEditing(stage));
  const { id: openId } = useParams({ strict: false });
  const navigate = useNavigate();
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const me = meResult?.value;
  if (boardResult && boardResult.isErr()) return <ErrorScreen error={boardResult.error} />;
  const close = () => navigate({ to: "/" });

  if (me === undefined) return <Page><Loading /></Page>;
  const stages = board?.stages ?? [];
  const first = stages[0];
  const open = requests?.find((r) => String(r._id) === openId); // удалённой заявки в списке нет, её панель закроется сама
  const authors = [...new Map((requests ?? []).map((r) => [r.author, { name: r.authorName, src: r.authorPhoto }]))];
  const picked = authors.some(([id]) => id === author) ? author : "all"; // последнюю заявку автора убрали: показываем всех
  const text = search.trim().toLowerCase();
  const found = requests?.filter((r) => (picked === "all" || r.author === picked) && r.title.toLowerCase().includes(text));

  return (
    <Page
      search={<SearchInput value={search} onChange={setSearch} ariaLabel="Поиск заявок" />}
      actions={
        <>
          {/* В шапке только кнопки с текстом: значок у кнопки, а не кнопка-значок */}
          {editor && (
            <Button icon="settings" onClick={() => setStagesOpen(true)}>
              Настройки
            </Button>
          )}
          <Button variant="primary" icon="plus" onClick={() => setAdding({})}>Заявка</Button>
        </>
      }
    >
      <Toolbar>
        {authors.length > 0 && (
          <Segments
            variant="chips"
            hideLabel
            label="Автор"
            value={picked}
            onChange={setAuthor}
            options={[
              { value: "all", label: "Все" },
              ...authors.map(([id, { name, src }]) => ({ value: id, label: name, start: <Avatar name={name} src={src} size={20} />, count: requests!.filter((r) => r.author === id).length })),
            ]}
          />
        )}
      </Toolbar>
      <Board
        ariaLabel="Заявки на закупку"
        items={found}
        // Пока этапы грузятся, три пустые колонки с заготовками карточек
        columns={board ? stages.map((s) => ({ id: s.key, title: s.name, color: s.color })) : ["1", "2", "3"].map((id) => ({ id, title: "" }))}
        columnOf={(r) => r.status}
        itemKey={(r) => r._id}
                onMove={(r, status) => move({ id: r._id, status })}
        onAdd={(key) => setAdding({ stage: key === first?.key ? undefined : stages.find((s) => s.key === key) })}
        
        // Этап правят прямо на доске: меню «…» у названия колонки, только отделу закупок
        columnMenu={(column) => {
          const i = stages.findIndex((s) => s.key === column.id);
          return editor && i >= 0 ? stageMenu(stages, i, requests?.filter((r) => r.status === column.id).length ?? 0) : [];
        }}
        addLabel="Новая заявка"
        onOpen={(r) => navigate({ to: "/requests/$id", params: { id: String(r._id) } })}
        card={(r) => (
          <BoardCard
            badge={<Badge tone={CATEGORIES[r.category]?.tone}>{CATEGORIES[r.category]?.name ?? r.category}</Badge>}
            title={r.title}
            note={r.comment}
            meta={`#${r._id} · ${rubles(r.sum)}`}
            counters={[
              ...(r.comments ? [{ icon: "message-circle" as const, value: r.comments, label: "Комментарии" }] : []),
              ...(r.invoice ? [{ icon: "paperclip" as const, label: "Приложен счёт" }] : []),
            ]}
            end={<Avatar name={r.authorName} src={r.authorPhoto} size={20} />}
          />
        )}
        empty={
          text ? (
            <Empty icon="search" title="Ничего не нашлось" description="Проверьте название или выберите всех авторов" />
          ) : (
            <Empty
              icon="shopping-cart"
              title="Заявок пока нет"
              description={`Добавьте первую, и она появится в колонке «${first?.name}»`}
              actions={<Button onClick={() => setAdding({})}>Новая заявка</Button>}
            />
          )
        }
      />
      {adding && <NewRequest stage={adding.stage} onClose={() => setAdding(undefined)} />}
      {stagesOpen && <SettingsDialog onClose={() => setStagesOpen(false)} />}
      {editing && <StageForm stage={editing} onClose={() => setEditing(undefined)} />}
      {open && (
        <Details
          request={open}
          me={{ id: me.id }}
          stages={stages}
          onAuthor={() => {
            setAuthor(open.author);
            close();
          }}
          onClose={close}
        />
      )}
    </Page>
  );
}
