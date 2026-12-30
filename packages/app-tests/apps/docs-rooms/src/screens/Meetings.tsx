import { Outlet, useNavigate } from "@tanstack/react-router";
import { useBooking } from "../booking";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, confirm, Empty, List, ListItem, Menu, today } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { when } from "../text";

/** Ближайшие встречи сотрудника: свои брони и те, куда его позвали. */
export function MeetingsScreen() {
  const meetingsResult = useQuery(api.bookings.mine, { from: today() });
  const cancel = useMutation(api.bookings.cancel);
  const navigate = useNavigate();
  const { book } = useBooking();

  if (meetingsResult && meetingsResult.isErr()) return <ErrorScreen error={meetingsResult.error} />;
  const meetings = meetingsResult?.value;
  return (
    <>
      {meetings?.length === 0 ? (
        <Empty
          icon="calendar"
          title="Ближайших встреч нет"
          description="Здесь будут брони, где вы автор или участник."
          actions={<Button onClick={() => book()}>Забронировать</Button>}
        />
      ) : (
        <List ariaLabel="Мои встречи">
          {meetings?.map((m) => (
            <ListItem
              key={m._id}
              title={m.title}
              description={`${m.roomName} · ${m.officeName}`}
              meta={when(m)}
              onClick={() => navigate({ to: "/meetings/$id", params: { id: String(m._id) } })}
              end={
                m.canChange && (
                  <Menu
                    label="Действия со встречей"
                    items={[
                      {
                        label: "Отменить бронь",
                        icon: "trash",
                        danger: true,
                        onSelect: async () => {
                          const text = `Встреча «${m.title}» пропадёт из календаря, и бот не напомнит о ней участникам. Действие нельзя отменить.`;
                          if (await confirm({ title: "Отмена брони", text, confirm: "Отменить бронь", cancel: "Оставить", danger: true })) return cancel({ id: m._id });
                        },
                      },
                    ]}
                  />
                )
              }
            />
          ))}
        </List>
      )}
      <Outlet />
    </>
  );
}
