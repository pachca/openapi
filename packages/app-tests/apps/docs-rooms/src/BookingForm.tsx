import { useRef } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, DateInput, FormDialog, Input, PeopleMultiSelect, Row, Select, TimeInput, today, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { minutes, timeAt } from "../shared/time";
import { equipment, LIMITS } from "../shared/rooms";

export type BookingValues = { title: string; room: string; date: string; start: string; end: string; guests: string[] };
export type Room = { _id: Id<"rooms">; name: string; seats: number; screen: boolean; video: boolean };

/** Значения формы: пустые с подставленным, что уже известно (переговорка, день, время). */
export const blank = (known: Partial<BookingValues>): BookingValues => ({ title: "", room: "", date: today(), start: "", end: "", guests: [], ...known });

/** Час после начала: конец подставляется сам, его остаётся поправить. */
export const hourAfter = (start: string): string => timeAt(minutes(start) + 60) ?? "";

/** Аргументы функций брони из значений формы. */
export const argsOf = ({ room, ...rest }: BookingValues) => ({ ...rest, room: Number(room) as Id<"rooms"> });

/** Поля брони: в окне новой и при правке в панели. */
export function BookingFields({ form, rooms }: { form: ReturnType<typeof useForm<BookingValues>>; rooms: readonly Room[] }) {
  const meResult = useQuery(api.people.me);
  const peopleResult = useQuery(api.team.list);
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const me = meResult?.value;
  if (peopleResult && peopleResult.isErr()) return <ErrorScreen error={peopleResult.error} />;
  const people = peopleResult?.value;
  const room = rooms.find((r) => String(r._id) === form.values.room);
  const { start, end } = form.values;
  return (
    <>
      <Input label="Тема" required maxLength={LIMITS.title} placeholder="Планёрка отдела продаж" {...form.field("title")} />
      <Select label="Переговорка" required options={rooms.map((r) => ({ value: String(r._id), label: r.name }))} hint={room && equipment(room)} {...form.field("room")} />
      <DateInput label="День" required min={today()} yearArrows={false} {...form.field("date")} />
      <Row>
        {/* Новое начало сдвигает конец, если он оказался раньше */}
        <TimeInput label="Начало" required value={start} onChange={(next) => form.set({ start: next, end: !end || end <= next ? hourAfter(next) : end })} />
        <TimeInput label="Конец" required min={start || undefined} {...form.field("end")} />
      </Row>
      <PeopleMultiSelect label="Участники" hint="Бот напомнит им о встрече за 10 минут" options={people?.filter((p) => p.id !== me?.id)} {...form.field("guests")} />
    </>
  );
}

/** Окно новой брони. `onClose` получает бронь, если её сделали: календарь переходит к ней. */
export function NewBooking({ initial, rooms, onClose }: { initial: BookingValues; rooms: readonly Room[]; onClose: (added?: BookingValues) => void }) {
  const add = useMutation(api.bookings.add);
  const form = useForm(initial);
  const added = useRef<BookingValues>(undefined);
  return (
    <FormDialog
      title="Новая бронь"
      submit="Забронировать"
      onSubmit={async () => {
        const addResult = await add(argsOf(form.values));
        if (addResult.isErr()) return addResult;
        added.current = form.values;
      }}
      onClose={() => onClose(added.current)}
    >
      <BookingFields form={form} rooms={rooms} />
    </FormDialog>
  );
}
