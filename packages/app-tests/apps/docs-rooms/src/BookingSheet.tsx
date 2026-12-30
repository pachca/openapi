import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, confirm, Empty, Facts, Form, Loading, Menu, Person, Sheet, Stack, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { argsOf, blank, BookingFields } from "./BookingForm";
import { dayName } from "./text";

/** Бронь в панели поверх календаря или списка встреч: у неё свой адрес, по нему ведёт кнопка в напоминании бота. */
export function BookingSheet({ id, onClose }: { id: Id<"bookings">; onClose: () => void }) {
  const bookingResult = useQuery(api.bookings.get, { id });
  const placesResult = useQuery(api.offices.list);
  const update = useMutation(api.bookings.update);
  const cancel = useMutation(api.bookings.cancel);
  const [editing, setEditing] = useState(false);
  const form = useForm(blank({}));

  if (bookingResult && bookingResult.isErr()) return <ErrorScreen error={bookingResult.error} />;
  const booking = bookingResult?.value;
  if (placesResult && placesResult.isErr()) return <ErrorScreen error={placesResult.error} />;
  const places = placesResult?.value;
  if (booking === undefined) {
    return (
      <Sheet title="Бронь" onClose={onClose}>
        <Loading />
      </Sheet>
    );
  }
  if (booking === null) {
    return (
      <Sheet title="Бронь" onClose={onClose}>
        <Empty icon="calendar" title="Бронь отменили" description="Переговорка в это время снова свободна." />
      </Sheet>
    );
  }

  const { title, date, start, end, author, guests } = booking;
  const rooms = places?.offices.find((o) => o._id === booking.office)?.rooms ?? [];
  const edit = () => {
    form.reset(blank({ title, room: String(booking.room), date, start, end, guests: guests.map((g) => g.id) }));
    setEditing(true);
  };
  const drop = async () => {
    const text = `Встреча «${title}» пропадёт из календаря, и бот не напомнит о ней участникам. Действие нельзя отменить.`;
    if (!(await confirm({ title: "Отмена брони", text, confirm: "Отменить бронь", cancel: "Оставить", danger: true }))) return;
    const cancelResult = await cancel({ id });
    if (cancelResult.isErr()) return cancelResult;
    onClose();
  };

  return (
    <Sheet
      title={editing ? "Редактирование брони" : "Бронь"}
      description={!editing && dayName(date)}
      onBack={editing ? () => setEditing(false) : undefined}
      unsaved={editing && form.changed}
      heading={!editing && title}
      actions={
        !editing &&
        booking.canChange && (
          <>
            <Button icon="edit" onClick={edit}>
              Изменить
            </Button>
            <Menu label="Действия с бронью" items={[{ label: "Отменить бронь", icon: "trash", danger: true, onSelect: drop }]} />
          </>
        )
      }
      onClose={onClose}
    >
      {editing ? (
        <Form submit="Сохранить изменения" disabled={!form.changed} onSubmit={() => update({ id, ...argsOf(form.values) })}>
          <BookingFields form={form} rooms={rooms} />
        </Form>
      ) : (
        <Facts
          items={[
            { label: "Время", value: `${start}–${end}`, icon: "clock" },
            { label: "Переговорка", value: `${booking.roomName} · ${booking.officeName}` },
            { label: "Автор", value: <Person name={author.name} src={author.src} /> },
            {
              label: "Участники",
              value: guests.length ? (
                <Stack gap={8}>
                  {guests.map((g) => (
                    <Person key={g.id} name={g.name} src={g.src} />
                  ))}
                </Stack>
              ) : (
                "Только автор"
              ),
            },
          ]}
        />
      )}
    </Sheet>
  );
}
