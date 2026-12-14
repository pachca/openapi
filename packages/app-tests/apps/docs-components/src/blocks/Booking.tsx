import { useState } from "react";
import { addDays, Button, Calendar, toast, today, Segments, Toolbar, weekStart, type CalendarEvent } from "@pachca/app-react/ui";

const ROOMS = { big: "Большая", small: "Малая" };
// Брони от понедельника этой недели: в приложении их отдаёт функция по комнате и неделе, weekStart(date) даёт её понедельник
const MONDAY = weekStart(today());
const at = (weekday: number, time: string) => `${addDays(MONDAY, weekday)}T${time}`;
const BOOKINGS: CalendarEvent[] = [
  { id: 1, title: "Планёрка", start: at(0, "10:00"), end: at(0, "10:30") },
  { id: 2, title: "Разбор продаж", start: at(1, "14:00"), end: at(1, "15:30"), tone: "purple" },
  { id: 3, title: "Интервью", start: at(2, "11:00"), end: at(2, "12:00"), tone: "green" },
  { id: 4, title: "Ремонт", start: addDays(MONDAY, 4), tone: "gray" },
];

/**
 * Бронь по часам: комнату выбирают переключателем в строке фильтров над календарём, неделя показана по часам. Свободный час открывает форму
 * брони с уже подставленным временем, занятый показывает бронь в панели. Главная кнопка экрана стоит в `actions`
 * календаря. В узком окне календарь показывает один день.
 */
export function Booking() {
  const [room, setRoom] = useState<keyof typeof ROOMS>("big");
  const [date, setDate] = useState(today());
  return (
    <>
      <Toolbar>
        <Segments hideLabel label="Переговорка" value={room} onChange={setRoom} options={ROOMS} />
      </Toolbar>
      <Calendar
        ariaLabel={`Переговорка «${ROOMS[room]}»`}
        view="week"
        date={date}
        onDateChange={setDate}
        events={room === "big" ? BOOKINGS : []}
        hours={[9, 19]}
        height={420}
        onOpen={(event) => toast(event.title ?? "Бронь")}
        onSlotClick={(slot) => toast(`Забронировать с ${slot.time}`)}
        actions={
          <Button variant="primary" icon="plus" onClick={() => toast("Новая бронь")}>
            Бронь
          </Button>
        }
      />
    </>
  );
}
