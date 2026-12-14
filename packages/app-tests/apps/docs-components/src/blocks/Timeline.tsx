import { useState } from "react";
import { addDays, Button, Calendar, toast, today, weekStart, type CalendarEvent, type CalendarView } from "@pachca/app-react/ui";

const PEOPLE = ["Анна Орлова", "Марат Галеев", "Дарья Титова", "Игорь Смирнов", "Ольга Серова"].map((name, i) => ({ id: String(i + 1), name }));
// Отпуска от понедельника этой недели: в приложении их отдаёт функция по дням, которые даёт calendarRange(date, view)
const day = (n: number) => addDays(weekStart(today()), n);
const VACATIONS: CalendarEvent[] = [
  { id: 1, row: "1", start: day(0), end: day(4) },
  { id: 2, row: "2", start: day(2), end: day(11), tone: "green" },
  { id: 3, row: "4", start: day(7), end: day(13), tone: "purple" },
];

/**
 * Кто когда: отпуска, дежурства или командировки строкой на сотрудника. Вид (неделя, две, месяц) выбирают в шапке
 * календаря, там же стоит главная кнопка экрана. Нажатие на день открывает форму с этой датой. В узком окне от сотрудника
 * остаётся аватар, а дни прокручиваются вбок.
 */
export function Timeline() {
  const [date, setDate] = useState(today());
  const [view, setView] = useState<CalendarView>("month");
  return (
    <Calendar
      label="Отпуска отдела"
      date={date}
      onDateChange={setDate}
      view={view}
      onViewChange={setView}
      views={["week", "2weeks", "month"]}
      rowsLabel="Сотрудник"
      rows={PEOPLE}
      events={VACATIONS}
      onDayClick={({ date: chosen }) => toast(`Отпуск с ${chosen}`)}
      onEventClick={() => toast("Открыли отпуск")}
      actions={
        <Button variant="primary" icon="plus" onClick={() => toast("Новый отпуск")}>
          Отпуск
        </Button>
      }
    />
  );
}
