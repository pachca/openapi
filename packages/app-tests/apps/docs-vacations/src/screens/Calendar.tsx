import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import { Banner, Button, Card, Empty, IconButton, Loading, Page, Person, Row, Stack, Toolbar } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { isWeekend, lastDay, shiftMonth } from "../../shared/dates";
import { crowded, monthName, periodName } from "../text";
import { useMe } from "../useMe";
import { NewVacation } from "./NewVacation";
import { Vacation } from "./Vacation";

const TONES = ["#ffd9cc", "#d6e4ff", "#d3f0dc", "#ffe9b8"];
const today = () => new Date().toLocaleDateString("sv-SE"); // ГГГГ-ММ-ДД в поясе сотрудника

export function Calendar() {
  const me = useMe();
  const [month, setMonth] = useState(today().slice(0, 7));
  const vacations = useQuery(api.vacations.inMonth, { month });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<Id<"vacations">>();

  if (me === undefined) return <Loading />;

  const days = Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const kind = (date: string) => [isWeekend(date) && "off", date === today() && "now", (Number(date.slice(8)) - 1) % 7 === 0 && "week"].filter(Boolean).join(" ");
  const sorted = [...(vacations ?? [])].sort((a, b) => a.from.localeCompare(b.from) || a.ownerName.localeCompare(b.ownerName));
  const people = [...new Map(sorted.map((x) => [x.owner, x.ownerName]))];
  const notes = crowded(month, days.length, (date) => new Set(sorted.filter((x) => x.from <= date && date <= x.to).map((x) => x.owner)).size);
  const open = sorted.find((x) => x._id === openId);
  // Колонка дня: отпуск с прошлого месяца начинается с первой, уходящий в следующий кончается последней
  const column = (date: string) => (date < days[0]! ? 1 : date > days.at(-1)! ? days.length : Number(date.slice(8)));

  return (
    <Page>
      <Toolbar
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Отпуск
          </Button>
        }
      >
        <Row gap={4}>
          <IconButton icon="chevron-left" label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))} />
          <b className="month">{monthName(month)}</b>
          <IconButton icon="chevron-right" label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))} />
        </Row>
        {month !== today().slice(0, 7) && (
          <Button size="sm" onClick={() => setMonth(today().slice(0, 7))}>
            Сегодня
          </Button>
        )}
      </Toolbar>

      {vacations?.length === 0 ? (
        <Empty icon="tree-palm" title="В этом месяце отпусков нет" />
      ) : (
        <Card>
          <div>
            <div className="row head">
              <span />
              <div className="days">
                {days.map((date) => (
                  <span key={date} className={kind(date)}>
                    {Number(date.slice(8))}
                  </span>
                ))}
              </div>
            </div>
            {vacations === undefined && <Loading />}
            {people.map(([owner, name], i) => (
              <div className="row" key={owner}>
                <Person name={name} />
                <div className="days track">
                  {days.map((date, d) => (
                    <i key={date} className={kind(date)} style={{ gridColumn: d + 1 }} />
                  ))}
                  {sorted
                    .filter((x) => x.owner === owner)
                    .map((x) => (
                      <button
                        key={x._id}
                        className="vacation"
                        style={{ gridColumn: `${column(x.from)} / ${column(x.to) + 1}`, background: TONES[i % TONES.length] }}
                        title={`${name}: ${periodName(x.from, x.to)}`}
                        aria-label={`${name}: ${periodName(x.from, x.to)}`}
                        onClick={() => setOpenId(x._id)}
                      >
                        {column(x.to) - column(x.from) > 3 && periodName(x.from, x.to)}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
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
