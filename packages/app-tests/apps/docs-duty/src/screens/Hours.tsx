import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, BarChart, Card, Person, Select, Table, Toolbar, plural, today } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { shiftMonth } from "../../shared/dates";
import { useTeam } from "../useTeam";
import { TeamFilter } from "./TeamFilter";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const monthName = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

/** Полгода назад и два месяца вперёд: прошлое для расчёта, будущее для проверки графика. */
const months = Array.from({ length: 9 }, (_, i) => shiftMonth(today().slice(0, 7), 2 - i)).map((value) => ({ value, label: monthName(value) }));

/**
 * Часы работы за месяц: у кого сколько дежурств и часов, чтобы делить нагрузку поровну и считать переработки. Дежурства на весь день
 * это не рабочие часы, а дни на связи: они идут отдельным столбцом.
 */
export function HoursScreen() {
  const { team } = useTeam();
  const [month, setMonth] = useState(today().slice(0, 7));
  const peopleResult = useQuery(api.shifts.hoursOfMonth, { team: team._id, month });
  if (peopleResult && peopleResult.isErr()) return <ErrorScreen error={peopleResult.error} />;
  const people = peopleResult?.value;
  const name = monthName(month).toLowerCase();

  return (
    <>
      <Toolbar>
        <TeamFilter />
        <Select label="Месяц" value={month} onChange={setMonth} options={months} />
      </Toolbar>
      {/* У команды, что дежурит на весь день, рабочих часов нет: график не нужен, дни видны в таблице */}
      {(people === undefined || people.some((p) => p.hours > 0)) && (
        <Card title="Часы дежурств" description={`Рабочие часы за ${name}`}>
          <BarChart
            ariaLabel={`Часы дежурств за ${name}`}
            data={people?.filter((p) => p.hours > 0)}
            category={(p) => p.name}
            start={(p) => <Avatar name={p.name} src={p.photo} size={20} />}
            orientation="horizontal"
            showValues
            series={[{ label: "Часы", value: (p) => p.hours, tone: "blue" }]}
            empty="В этом месяце дежурств по часам нет"
          />
        </Card>
      )}
      <Table
        ariaLabel={`Дежурства и часы за ${name}`}
        rows={people}
        rowKey={(p) => p.userId}
        columns={[
          { title: "Сотрудник", cell: (p) => <Person name={p.name} src={p.photo} /> },
          { title: "Дежурства", align: "right", cell: (p) => p.shifts || "—" },
          { title: "Часы", align: "right", cell: (p) => (p.hours ? plural(p.hours, "час", "часа", "часов") : "—") },
          { title: "Весь день", align: "right", hideWhenNarrow: true, cell: (p) => (p.allDay ? plural(p.allDay, "день", "дня", "дней") : "—") },
        ]}
        empty="В команде пока никого нет"
      />
    </>
  );
}
