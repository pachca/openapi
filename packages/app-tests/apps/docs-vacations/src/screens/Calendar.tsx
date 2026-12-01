import { useState } from "react";
import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { isWeekend, lastDay, shiftMonth } from "../../shared/dates";
import { crowded, monthName, periodName } from "../text";
import { Avatar } from "../ui/Avatar";
import { Icon, PLUS } from "../ui/Dialog";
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

  if (me === undefined) return <main className="muted">Загрузка…</main>;

  const days = Array.from({ length: lastDay(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const kind = (date: string) => [isWeekend(date) && "off", date === today() && "now", (Number(date.slice(8)) - 1) % 7 === 0 && "week"].filter(Boolean).join(" ");
  const sorted = [...(vacations ?? [])].sort((a, b) => a.from.localeCompare(b.from) || a.ownerName.localeCompare(b.ownerName));
  const people = [...new Map(sorted.map((x) => [x.owner, x.ownerName]))];
  const notes = crowded(month, days.length, (date) => new Set(sorted.filter((x) => x.from <= date && date <= x.to).map((x) => x.owner)).size);
  const open = sorted.find((x) => x._id === openId);
  // Колонка дня: отпуск с прошлого месяца начинается с первой, уходящий в следующий кончается последней
  const column = (date: string) => (date < days[0]! ? 1 : date > days.at(-1)! ? days.length : Number(date.slice(8)));

  return (
    <main>
      <div className="bar">
        <div>
          <div className="month">
            <button className="icon" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}>
              <Icon path="M15 5l-7 7 7 7" />
            </button>
            <b>{monthName(month)}</b>
            <button className="icon" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))}>
              <Icon path="M9 5l7 7-7 7" />
            </button>
          </div>
          {month !== today().slice(0, 7) && (
            <button className="chip" onClick={() => setMonth(today().slice(0, 7))}>
              Сегодня
            </button>
          )}
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Icon path={PLUS} /> Отпуск
        </button>
      </div>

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
      {vacations === undefined && <p className="empty">Загрузка…</p>}
      {vacations?.length === 0 && <p className="empty">В этом месяце отпусков нет</p>}
      {people.map(([owner, name], i) => (
        <div className="row" key={owner}>
          <span className="who">
            <Avatar name={name} /> <span>{name}</span>
          </span>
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
      <div className="notes">
        {notes.map((note) => (
          <p className="note" key={note}>
            {note}
          </p>
        ))}
      </div>

      {adding && <NewVacation onClose={() => setAdding(false)} onAdded={(from) => setMonth(from.slice(0, 7))} />}
      {open && <Vacation vacation={open} own={open.owner === me.id} onClose={() => setOpenId(undefined)} />}
    </main>
  );
}
