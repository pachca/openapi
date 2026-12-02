import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { Banner, Button, Loading, Page, Stack, Timeline, today } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { lastDay } from "../../shared/dates";
import { crowded } from "../text";
import { useMe } from "../useMe";
import { NewVacation } from "./NewVacation";
import { Vacation } from "./Vacation";

export function Calendar() {
  const me = useMe();
  const [month, setMonth] = useState(today().slice(0, 7));
  const vacations = useQuery(api.vacations.inMonth, { month });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<Id<"vacations">>();

  if (me === undefined) return <Loading />;

  const sorted = [...(vacations ?? [])].sort((a, b) => a.from.localeCompare(b.from) || a.ownerName.localeCompare(b.ownerName));
  // Строка на сотрудника, у которого в месяце есть отпуск, по порядку первых отпусков
  const people = [...new Map(sorted.map((x) => [x.owner, { id: x.owner, name: x.ownerName }])).values()];
  const bars = vacations && sorted.map((x) => ({ id: x._id, row: x.owner, start: x.from, end: x.to }));
  const notes = crowded(month, lastDay(month), (date) => new Set(sorted.filter((x) => x.from <= date && date <= x.to).map((x) => x.owner)).size);
  const open = sorted.find((x) => x._id === openId);

  return (
    <Page>
      <Timeline
        label="Отпуска отдела"
        month={month}
        onMonthChange={setMonth}
        rows={people}
        events={bars}
        onEventClick={(bar) => setOpenId(bar.id)}
        empty={vacations === undefined ? <Loading /> : "В этом месяце отпусков нет"}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Отпуск
          </Button>
        }
      />
      {notes.length > 0 && (
        <Banner tone="yellow">
          <Stack gap={4}>
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </Stack>
        </Banner>
      )}

      {adding && (
        <NewVacation
          onClose={(from) => {
            setAdding(false);
            if (from) setMonth(from.slice(0, 7));
          }}
        />
      )}
      {open && <Vacation vacation={open} own={open.owner === me.id} onClose={() => setOpenId(undefined)} />}
    </Page>
  );
}
