import { useState } from "react";
import {
  Button,
  CalendarMonth,
  CalendarWeek,
  Timeline,
  toast,
  type CalendarEvent,
  type TimelineEvent,
} from "@pachca/app-react/ui";

export function CalendarMonthExample() {
  const [month, setMonth] = useState("2026-12");
  const duty: CalendarEvent[] = [
    { id: 1, title: "Дежурит Марат", start: "2026-11-30", end: "2026-12-06" },
    { id: 2, title: "Релиз", start: "2026-12-03T18:00", end: "2026-12-03T20:00", tone: "purple" },
    { id: 3, title: "Дежурит Анна", start: "2026-12-07", end: "2026-12-13", tone: "green" },
    { id: 4, title: "Аудит", start: "2026-12-10T22:00", end: "2026-12-10T23:30", tone: "yellow" },
    { id: 5, title: "Дежурит Игорь", start: "2026-12-14", end: "2026-12-20" },
    { id: 6, title: "Дежурит Дарья", start: "2026-12-21", end: "2026-12-27", tone: "green" },
  ];
  return (
    <CalendarMonth
      label="Дежурства"
      month={month}
      onMonthChange={setMonth}
      events={duty}
      onEventClick={(event) => toast(event.title)}
    />
  );
}

export function CalendarWeekExample() {
  const [date, setDate] = useState("2026-12-02");
  // В приложении брони недели отдаёт сервер: useQuery(api.rooms.week, { from: weekStart(date) })
  const bookings: CalendarEvent[] = [
    { id: 1, title: "Планёрка", start: "2026-11-30T10:00", end: "2026-11-30T10:30" },
    { id: 2, title: "Разбор продаж", start: "2026-12-01T14:00", end: "2026-12-01T15:30", tone: "purple" },
    { id: 3, title: "Интервью", start: "2026-12-02T11:00", end: "2026-12-02T12:00", tone: "green" },
    { id: 4, title: "Демо клиенту", start: "2026-12-02T14:00", end: "2026-12-02T15:00", tone: "red" },
    { id: 5, title: "Обучение", start: "2026-12-03T13:00", end: "2026-12-03T16:00", tone: "yellow" },
  ];
  return (
    <CalendarWeek
      label="Переговорка «Большая»"
      date={date}
      onDateChange={setDate}
      events={bookings}
      hours={[9, 19]}
      height={400}
      onSlotClick={(slot) => toast(`Забронировать с ${slot.time}`)}
    />
  );
}

export function TimelineExample() {
  const [month, setMonth] = useState("2026-12");
  const people = [
    { id: 1, name: "Анна Орлова" },
    { id: 2, name: "Марат Галеев" },
    { id: 3, name: "Дарья Титова" },
    { id: 4, name: "Игорь Смирнов" },
  ];
  const vacations: TimelineEvent[] = [
    { id: 1, row: 1, start: "2026-12-03", end: "2026-12-11" },
    { id: 2, row: 2, start: "2026-12-07", end: "2026-12-18" },
    { id: 3, row: 3, start: "2026-12-14", end: "2026-12-20" },
    { id: 4, row: 1, start: "2026-12-21", end: "2026-12-25", title: "Командировка", tone: "gray" },
    { id: 5, row: 4, start: "2026-12-21", end: "2027-01-03" },
  ];
  return (
    <Timeline
      label="Отпуска отдела"
      month={month}
      onMonthChange={setMonth}
      rows={people}
      events={vacations}
      actions={
        <Button variant="primary" icon="plus">
          Отпуск
        </Button>
      }
    />
  );
}
