import { useState } from "react";
import { addDays, Button, Calendar, toast, today, Segments, Toolbar, weekStart, type CalendarEvent } from "@pachca/app-react/ui";

// У каждой переговорки свой календарь броней: переключатель выбирает, чей показан
const ROOMS = { big: "Большая", small: "Малая" };
// Брони от понедельника этой недели: в приложении их отдаёт функция по комнате и неделе, weekStart(date) даёт её понедельник
const MONDAY = weekStart(today());
const at = (weekday: number, time: string) => `${addDays(MONDAY, weekday)}T${time}`;
const BOOKINGS: Record<keyof typeof ROOMS, CalendarEvent[]> = {
  big: [
    { id: 1, title: "Планёрка", start: at(0, "10:00"), end: at(0, "10:30") },
    { id: 2, title: "Разбор продаж", start: at(1, "14:00"), end: at(1, "15:30"), tone: "purple" },
    { id: 3, title: "Интервью", start: at(2, "11:00"), end: at(2, "12:00"), tone: "green" },
    { id: 4, title: "Ремонт", start: addDays(MONDAY, 4), tone: "gray" },
  ],
  small: [
    { id: 5, title: "Созвон с клиентом", start: at(0, "12:00"), end: at(0, "13:00"), tone: "green" },
    { id: 6, title: "Встреча один на один", start: at(3, "16:00"), end: at(3, "17:00") },
  ],
};

/**
 * Бронь по часам: календарь показывает неделю одной переговорки, какой именно, выбирает переключатель над ним. Свободный
 * час открывает форму брони с уже подставленным временем, занятый показывает бронь в панели. Главная кнопка экрана стоит
 * в `actions` календаря. В узком окне календарь показывает один день.
 */
export function Booking() {
  const [room, setRoom] = useState<keyof typeof ROOMS>("big");
  const [date, setDate] = useState(today());
  return (
    <>
      {/* Подпись слева говорит, что выбирает переключатель: одни «Большая» и «Малая» непонятны */}
      <Toolbar count="Переговорка" actions={<Segments hideLabel label="Переговорка" value={room} onChange={setRoom} options={ROOMS} />} />
      <Calendar
        ariaLabel={`Переговорка «${ROOMS[room]}»`}
        view="week"
        date={date}
        onDateChange={setDate}
        events={BOOKINGS[room]}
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
