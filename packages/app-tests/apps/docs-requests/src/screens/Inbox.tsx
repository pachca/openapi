import { useState } from "react";
import { Outlet, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Badge, Button, Empty, List, ListItem, Loading, Segments, Toolbar, toast } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { facts } from "../../shared/requests";
import { day, waitsFor } from "../looks";
import { RejectDialog } from "../RequestSheet";

type Tab = "waiting" | "done";

/** Что просят, одной строкой: «🌴 Отпуск · 14.07.2027 – 27.07.2027, 14 дней». */
const about = (r: { emoji: string; title: string; text?: string; startsOn?: string; endsOn?: string; sum?: number }) =>
  [`${r.emoji} ${r.title}`, facts(r) || r.text].filter(Boolean).join(" · ");

export function InboxScreen() {
  const [tab, setTab] = useState<Tab>("waiting");
  const waiting = useQuery(api.approvals.inbox);
  const done = useQuery(api.approvals.decided, tab === "done" ? {} : "skip");
  const decide = useMutation(api.approvals.decide);
  const [rejecting, setRejecting] = useState<Id<"requests">>();
  const navigate = useNavigate();
  const open = (id: Id<"requests">) => navigate({ to: "/inbox/$id", params: { id: String(id) } });
  const rows = tab === "waiting" ? waiting : done;

  return (
    <>
      {/* Вкладки у приложения одни, в шапке: списки внутри раздела переключают кнопки */}
      <Toolbar
        actions={
          <Segments
            hideLabel
            label="Какие заявки показать"
            value={tab}
            onChange={setTab}
            options={[
              { value: "waiting", label: "Ждут решения", count: waiting?.length || undefined },
              { value: "done", label: "Решённые" },
            ]}
          />
        }
      />
      {rows === undefined ? (
        <Loading />
      ) : rows.length === 0 ? (
        tab === "waiting" ? (
          <Empty icon="clipboard-check" title="Всё согласовано" description="Новая заявка появится здесь, а бот напишет о ней в личные сообщения" />
        ) : (
          <Empty icon="history" title="Решений пока нет" description="Здесь останутся заявки, которые вы согласовали или отклонили" />
        )
      ) : tab === "waiting" ? (
        // Список живой: заявка, которую решили кнопкой под сообщением бота, пропадёт и с открытого экрана
        <List ariaLabel="Заявки, которые ждут решения">
          {rows.map((r) => (
            <ListItem
              key={r.id}
              start={<Avatar name={r.authorName} src={r.authorPhoto} decorative />}
              title={r.authorName}
              description={about(r)}
              meta={`Ждёт ${waitsFor(r.askedAt)}`}
              onClick={() => open(r.id)}
              end={
                <>
                  <Button
                    variant="primary"
                    onClick={async () => {
                      await decide({ request: r.id, approve: true });
                      toast("Заявка согласована", { tone: "success" });
                    }}
                  >
                    Согласовать
                  </Button>
                  <Button onClick={() => setRejecting(r.id)}>
                    Отклонить
                  </Button>
                </>
              }
            />
          ))}
        </List>
      ) : (
        <List ariaLabel="Заявки, по которым вы решили">
          {rows.map((r) => (
            <ListItem
              key={r.id}
              start={<Avatar name={r.authorName} src={r.authorPhoto} decorative />}
              title={r.authorName}
              badge={<Badge tone={r.state === "approved" ? "green" : "red"}>{r.state === "approved" ? "Вы согласовали" : "Вы отклонили"}</Badge>}
              description={about(r)}
              meta={r.decidedAt ? day(r.decidedAt) : undefined}
              onClick={() => open(r.id)}
            />
          ))}
        </List>
      )}
      {rejecting && <RejectDialog request={rejecting} onClose={() => setRejecting(undefined)} />}
      <Outlet />
    </>
  );
}
