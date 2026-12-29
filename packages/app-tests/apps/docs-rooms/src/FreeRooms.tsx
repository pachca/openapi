import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, DateInput, Dialog, List, ListItem, NumberInput, Row, Select, Stack, Text, TimeInput, today, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { isDate } from "../shared/dates";
import { isTime, minutes, timeAt } from "../shared/time";
import { equipment, LIMITS } from "../shared/rooms";
import { blank, type BookingValues } from "./BookingForm";
import { nextSlot } from "./text";

const DURATIONS = [
  { value: "30", label: "30 минут" },
  { value: "60", label: "1 час" },
  { value: "90", label: "1,5 часа" },
  { value: "120", label: "2 часа" },
  { value: "180", label: "3 часа" },
];

/** Подбор по времени и числу людей: список свободных переговорок офиса обновляется, пока меняют поля. Нажатие открывает бронь с подставленным временем. */
export function FreeRooms({ office, onPick, onClose }: { office: Id<"offices">; onPick: (draft: BookingValues) => void; onClose: () => void }) {
  const form = useForm({ ...nextSlot(), length: "60", seats: 2 as number | null });
  const { date, start, length, seats } = form.values;
  const end = isTime(start) ? timeAt(minutes(start) + Number(length)) : undefined;
  const ready = isDate(date) && date >= today() && !!end && !!seats;
  const roomsResult = useQuery(api.bookings.free, ready ? { office, date, start, end, seats } : "skip");

  if (roomsResult && roomsResult.isErr()) return <ErrorScreen error={roomsResult.error} />;
  const rooms = roomsResult?.value;
  return (
    <Dialog title="Свободная переговорка" onClose={onClose}>
      <Stack gap={16}>
        <DateInput label="День" required min={today()} yearArrows={false} {...form.field("date")} />
        <Row>
          <TimeInput label="Начало" required {...form.field("start")} />
          <Select label="Длительность" options={DURATIONS} {...form.field("length")} />
        </Row>
        <NumberInput label="Сколько человек" required min={1} max={LIMITS.seats} {...form.field("seats")} />
        {ready ? (
          <List ariaLabel="Свободные переговорки" empty="На это время свободных переговорок нет. Попробуйте другое время или день.">
            {rooms?.map((room) => (
              <ListItem
                key={room._id}
                title={room.name}
                description={equipment(room)}
                end={<Button onClick={() => onPick(blank({ room: String(room._id), date, start, end }))}>Занять</Button>}
              />
            ))}
          </List>
        ) : (
          <Text tone="muted">Укажите день, время и сколько будет человек, и здесь появятся свободные переговорки.</Text>
        )}
      </Stack>
    </Dialog>
  );
}
