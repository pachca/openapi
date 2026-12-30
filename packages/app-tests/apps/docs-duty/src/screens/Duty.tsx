import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, calendarRange, Calendar, today, Toolbar, type CalendarView } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { hoursName } from "../../shared/shifts";
import { useTeam } from "../useTeam";
import { NewShift } from "./ShiftForm";
import { TeamFilter } from "./TeamFilter";

/**
 * График дежурств команды: строка на сотрудника, полоса на дежурство. На экране только строка фильтров и график: вызов и просьбы
 * о замене в «Уведомлениях» шапки, а чьё дежурство идёт сейчас, видно по зелёной полосе.
 */
export function DutyScreen() {
  const { teams, team, coordinator, openShift } = useTeam();
  const [date, setDate] = useState(today());
  const [view, setView] = useState<CalendarView>("2weeks");
  const range = calendarRange(date, view);
  const membersResult = useQuery(api.teams.members, { team: team._id });
  const shiftsResult = useQuery(api.shifts.inRange, { team: team._id, ...range });
  const shifts = shiftsResult?.isOk() ? shiftsResult.value : undefined;
  const dutyResult = useQuery(api.shifts.now, { team: team._id });
  const [adding, setAdding] = useState<{ from?: string; userId?: string }>();

  if (membersResult && membersResult.isErr()) return <ErrorScreen error={membersResult.error} />;
  const members = membersResult?.value;
  if (shiftsResult && shiftsResult.isErr()) return <ErrorScreen error={shiftsResult.error} />;
  if (dutyResult && dutyResult.isErr()) return <ErrorScreen error={dutyResult.error} />;
  const duty = dutyResult?.value;
  const pickDay = (from?: string) => {
    setAdding(undefined);
    if (from) setDate(from);
  };

  const bars = shifts?.map((x) => ({
    id: x._id,
    row: x.userId,
    start: x.from,
    end: x.to,
    // Дежурство, что идёт сейчас, зелёное, а та, на которую ищут замену, жёлтая
    tone: x.swap ? ("yellow" as const) : duty?._id === x._id ? ("green" as const) : ("blue" as const),
    icon: x.swap ? ("refresh-cw" as const) : undefined,
    // На полосе часы дежурства: 08:00–16:00
    text: x.swap ? "Ищет замену" : [x.start && x.end ? hoursName(x) : undefined, x.backupName && `резерв ${x.backupName}`].filter(Boolean).join(" · ") || undefined,
  }));

  return (
    <>
      {/* Одной команде выбирать не из чего: строки фильтров нет, график начинается сразу */}
      {teams.length > 1 && (
        <Toolbar>
          <TeamFilter />
        </Toolbar>
      )}

      <Calendar
        ariaLabel={`График дежурств, команда «${team.name}»`}
        date={date}
        onDateChange={setDate}
        view={view}
        onViewChange={setView}
        views={["week", "2weeks", "month"]}
        rowsLabel="Сотрудник"
        rows={members}
        events={bars}
        onOpen={(bar) => openShift(bar.id)}
        {...(coordinator && { onDayClick: ({ date: from, row }) => setAdding({ from, userId: row && String(row.id) }) })}
        empty={coordinator ? "В команде пока никого нет. Добавьте сотрудников в составе команды." : "В команде пока никого нет"}
        actions={
          coordinator && (
            <Button variant="primary" icon="plus" onClick={() => setAdding({})}>
              Дежурство
            </Button>
          )
        }
      />

      {adding && members && <NewShift team={team._id} members={members} {...adding} onClose={pickDay} />}
    </>
  );
}
