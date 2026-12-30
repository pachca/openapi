import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Calendar, Empty, Loading, Select, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { brief } from "../../shared/rooms";
import { minutes } from "../../shared/time";
import { useBooking } from "../booking";
import { blank, hourAfter } from "../BookingForm";

/** День офиса по часам: строка на переговорку, свободное время видно сразу, нажатие на него открывает бронь этой переговорки. Офис выбирают над календарём, «Найти свободную» и «Забронировать» стоят в шапке приложения. */
/** Рабочие часы 8–20, а бронь раньше или позже раздвигает шкалу: иначе её не видно, и переговорка кажется свободной. */
function hoursOf(bookings: readonly { start: string; end: string }[] | undefined): [number, number] {
  let [from, to] = [8, 20];
  for (const b of bookings ?? []) {
    from = Math.min(from, Number(b.start.slice(0, 2)));
    to = Math.max(to, Math.min(24, Math.ceil(minutes(b.end) / 60)));
  }
  return [from, to];
}

export function BookScreen() {
  const { places, office, pickOffice, date, setDate, book } = useBooking();
  const navigate = useNavigate();
  const bookingsResult = useQuery(api.bookings.day, office ? { office: office._id, date } : "skip");

  if (bookingsResult && bookingsResult.isErr()) return <ErrorScreen error={bookingsResult.error} />;
  const bookings = bookingsResult?.value;
  if (places === undefined) return <Loading />;
  if (!office) {
    return (
      <Empty
        icon="building-2"
        title="Переговорок пока нет"
        description={places.canManage ? "Добавьте офис и его переговорки: сколько человек помещается, есть ли экран и ВКС." : "Их добавит администратор офиса."}
        actions={places.canManage && <Button render={<Link to="/settings" />}>Добавить офис</Button>}
      />
    );
  }

  return (
    <>
      {/* Один отбор над календарём: офис, и только когда их несколько. Вместимость и экран у каждой переговорки подписаны в её строке */}
      {places.offices.length > 1 && (
        <Toolbar>
          <Select label="Офис" options={places.offices.map((o) => ({ value: String(o._id), label: o.name }))} value={String(office._id)} onChange={pickOffice} />
        </Toolbar>
      )}
      {office.rooms.length ? (
        <Calendar
          ariaLabel={`Переговорки офиса «${office.name}»`}
          view="day"
          date={date}
          onDateChange={setDate}
          rows={office.rooms.map((r) => ({ id: r._id, name: r.name, icon: "door-open" as const, description: brief(r) }))}
          rowsLabel="Переговорка"
          hours={hoursOf(bookings)}
          // Свои встречи зелёные: где сотрудник автор или участник
          events={bookings?.map((b) => ({ id: b._id, row: b.room, title: b.title, start: `${b.date}T${b.start}`, end: `${b.date}T${b.end}`, tone: b.mine ? "green" : "blue" }))}
          onOpen={(event) => navigate({ to: "/book/$id", params: { id: String(event.id) } })}
          onSlotClick={(slot) => book(blank({ room: String(slot.row?.id ?? office.rooms[0]!._id), date: slot.date, start: slot.time, end: hourAfter(slot.time) }))}
        />
      ) : (
        <Empty
          icon="building-2"
          title="В этом офисе пока нет переговорок"
          description={places.canManage ? "Добавьте их в «Настройках»." : "Их добавит администратор офиса."}
          actions={places.canManage && <Button render={<Link to="/settings" />}>Добавить переговорку</Button>}
        />
      )}

      <Outlet />
    </>
  );
}
