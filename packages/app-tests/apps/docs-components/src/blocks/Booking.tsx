import { useState } from "react";
import { Button, Calendar, toast, today, type CalendarEvent } from "@pachca/app-react/ui";

// Переговорки офиса строками: значок вместо фото, под названием вместимость и что есть в комнате
const ROOMS = [
  { id: "mayak", name: "Маяк", icon: "door-open" as const, description: "4 места · экран" },
  { id: "orbita", name: "Орбита", icon: "door-open" as const, description: "6 мест · экран · ВКС" },
  { id: "kosmos", name: "Космос", icon: "door-open" as const, description: "12 мест · экран · ВКС" },
];
// Брони дня: в приложении их отдаёт функция по офису и дню, время без пояса, как в офисе
const DAY = today();
const at = (time: string) => `${DAY}T${time}`;
const BOOKINGS: CalendarEvent[] = [
  { id: 1, row: "mayak", title: "Планёрка", start: at("10:00"), end: at("10:30") },
  { id: 2, row: "mayak", title: "Разбор продаж", start: at("14:00"), end: at("15:30"), tone: "purple" },
  { id: 3, row: "orbita", title: "Интервью", start: at("11:00"), end: at("12:00"), tone: "green" },
  { id: 4, row: "kosmos", title: "Общая встреча", start: at("12:00"), end: at("13:00") },
  { id: 5, row: "kosmos", title: "Ретро", start: at("16:00"), end: at("17:00"), tone: "yellow" },
];

/**
 * Бронь по часам: день офиса, строка на переговорку, свободное время видно сразу. Нажатие на свободное место строки открывает
 * форму брони этой переговорки с этого часа, занятое показывает бронь в панели. Главная кнопка экрана стоит в `actions`
 * календаря. В узком окне от строки остаётся название, часы листаются вбок.
 */
export function Booking() {
  const [date, setDate] = useState(today());
  return (
    <Calendar
      ariaLabel="Переговорки офиса"
      view="day"
      date={date}
      onDateChange={setDate}
      rows={ROOMS}
      rowsLabel="Переговорка"
      events={date === DAY ? BOOKINGS : []}
      hours={[9, 19]}
      onOpen={(event) => toast(event.title ?? "Бронь")}
      onSlotClick={(slot) => toast(`Забронировать «${slot.row?.name}» с ${slot.time}`)}
      actions={
        <Button variant="primary" icon="plus" onClick={() => toast("Новая бронь")}>
          Бронь
        </Button>
      }
    />
  );
}
