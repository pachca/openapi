import { useState } from "react";
import {
  addDays,
  Button,
  Calendar,
  toast,
  today,
  weekStart,
  type CalendarEvent,
  type CalendarView,
} from "@pachca/app-react/ui";

export function CalendarMonthExample() {
  const [date, setDate] = useState(today());
  // Числа текущего месяца: пример открывается на нём, сегодня видно. В приложении события месяца отдаёт сервер
  const day = (n: number) => `${today().slice(0, 7)}-${String(n).padStart(2, "0")}`;
  const events: CalendarEvent[] = [
    { id: 1, title: "Релиз", start: `${day(3)}T18:00`, end: `${day(3)}T20:00`, tone: "purple" },
    { id: 2, title: "Конференция", start: day(8), end: day(10), tone: "green" },
    { id: 3, title: "Аудит", start: `${day(10)}T22:00`, end: `${day(10)}T23:30`, tone: "yellow" },
    { id: 4, title: "Отчёт", start: day(15), tone: "red" },
    { id: 5, title: "Ретро", start: `${day(21)}T11:00`, end: `${day(21)}T12:30` },
  ];
  return (
    <Calendar
      ariaLabel="Релизы и сроки"
      date={date}
      onDateChange={setDate}
      events={events}
      onOpen={(event) => toast(event.title ?? "Событие")}
    />
  );
}

export function CalendarWeekExample() {
  const [date, setDate] = useState(today());
  // В приложении брони недели отдаёт сервер: useQuery(api.rooms.week, { from: weekStart(date) })
  const monday = weekStart(today());
  const at = (weekday: number, time: string) => `${addDays(monday, weekday)}T${time}`;
  const bookings: CalendarEvent[] = [
    { id: 1, title: "Планёрка", start: at(0, "10:00"), end: at(0, "10:30") },
    { id: 2, title: "Разбор продаж", start: at(1, "14:00"), end: at(1, "15:30"), tone: "purple" },
    { id: 3, title: "Интервью", start: at(2, "11:00"), end: at(2, "12:00"), tone: "green" },
    { id: 4, title: "Демо клиенту", start: at(2, "14:00"), end: at(2, "15:00"), tone: "red" },
    { id: 5, title: "Обучение", start: at(3, "13:00"), end: at(3, "16:00"), tone: "yellow" },
    { id: 6, title: "Ремонт", start: addDays(monday, 4), tone: "gray" },
  ];
  return (
    <Calendar
      ariaLabel="Переговорка «Большая»"
      view="week"
      date={date}
      onDateChange={setDate}
      events={bookings}
      hours={[9, 19]}
      height={400}
      onSlotClick={(slot) => toast(`Забронировать с ${slot.time}`)}
    />
  );
}

export function CalendarDayExample() {
  const [date, setDate] = useState(today());
  // День офиса по часам: строка на переговорку. В приложении брони дня отдаёт сервер по офису и дню
  const rooms = [
    { id: "mayak", name: "Маяк", icon: "door-open" as const, description: "4 места · экран" },
    { id: "orbita", name: "Орбита", icon: "door-open" as const, description: "6 мест · экран · ВКС" },
    { id: "kosmos", name: "Космос", icon: "door-open" as const, description: "12 мест · экран · ВКС" },
  ];
  const at = (time: string) => `${date}T${time}`;
  const bookings: CalendarEvent[] = [
    { id: 1, row: "mayak", title: "Планёрка", start: at("10:00"), end: at("10:30") },
    { id: 2, row: "mayak", title: "Разбор продаж", start: at("13:00"), end: at("14:30"), tone: "purple" },
    { id: 3, row: "orbita", title: "Интервью", start: at("11:00"), end: at("12:00"), tone: "green" },
    { id: 4, row: "kosmos", title: "Общая встреча", start: at("12:00"), end: at("13:00") },
    { id: 5, row: "kosmos", title: "Ретро", start: at("15:00"), end: at("16:30"), tone: "yellow" },
  ];
  return (
    <Calendar
      ariaLabel="Переговорки офиса"
      view="day"
      date={date}
      onDateChange={setDate}
      rows={rooms}
      rowsLabel="Переговорка"
      events={bookings}
      hours={[9, 18]}
      onSlotClick={(slot) => toast(`Забронировать «${slot.row?.name}» с ${slot.time}`)}
    />
  );
}

export function TimelineExample() {
  const [date, setDate] = useState(today());
  const [view, setView] = useState<CalendarView>("month");
  const day = (n: number) => `${today().slice(0, 7)}-${String(n).padStart(2, "0")}`;
  const people = [
    { id: 1, name: "Анна Орлова" },
    { id: 2, name: "Марат Галеев" },
    { id: 3, name: "Дарья Титова" },
    { id: 4, name: "Игорь Смирнов" },
  ];
  const vacations: CalendarEvent[] = [
    { id: 1, row: 1, start: day(3), end: day(11) },
    { id: 2, row: 2, start: day(7), end: day(18) },
    { id: 3, row: 3, start: day(14), end: day(20) },
    { id: 4, row: 1, start: day(21), end: day(25), title: "Командировка", tone: "gray" },
    // Отпуск уходит в следующий месяц
    { id: 5, row: 4, start: day(21), end: addDays(day(21), 13) },
  ];
  return (
    <Calendar
      ariaLabel="Отпуска отдела"
      date={date}
      onDateChange={setDate}
      view={view}
      onViewChange={setView}
      views={["week", "2weeks", "month"]}
      rowsLabel="Сотрудник"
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
