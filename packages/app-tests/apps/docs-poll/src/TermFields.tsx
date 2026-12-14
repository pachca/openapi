import { addDays, Avatar, DateInput, Row, SettingsRow, Switch, TimeInput, Segments, today, type FormCheck, type FormField } from "@pachca/app-react/ui";
import { remindAt } from "../shared/dates";
import { moment } from "./time";

export type Term = "none" | "hour" | "day" | "3days" | "week" | "exact";

/** Поля срока в форме: готовый срок считается от минуты отправки, точный задают днём и временем. */
export interface TermValues {
  term: Term;
  date: string;
  time: string;
}

const HOUR = 3_600_000;
const TERMS: Record<Exclude<Term, "none" | "exact">, number> = { hour: HOUR, day: 24 * HOUR, "3days": 72 * HOUR, week: 168 * HOUR };
const two = (n: number) => String(n).padStart(2, "0");

/** С чего начинает форма: срок идущего опроса встаёт точным временем, без него день и время ждут завтрашних 18:00. */
export function termValues(closesAt?: number, term: Term = closesAt ? "exact" : "none"): TermValues {
  const at = closesAt ? new Date(closesAt) : undefined;
  return {
    term,
    date: at ? `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}` : addDays(today(), 1),
    time: at ? `${two(at.getHours())}:${two(at.getMinutes())}` : "18:00",
  };
}

/** Когда опрос завершится при таком выборе. */
export const closesAtOf = (v: TermValues): number | undefined =>
  v.term === "none" ? undefined : v.term === "exact" ? new Date(`${v.date}T${v.time || "18:00"}`).getTime() : Date.now() + TERMS[v.term];

/** Когда бот напомнит: за сутки до конца, у короткого опроса на половине срока. Без срока и за два часа напомнить не успеть. */
export const remindsAtOf = (closesAt: number | undefined): number | null => (closesAt === undefined ? null : remindAt(Date.now(), closesAt));

interface Props {
  term: FormField<Term>;
  date: FormField<string>;
  time: FormField<string>;
  remind: FormCheck<boolean>;
}

/** Срок опроса и напоминание перед концом: одни поля в конструкторе и в окне «Изменить срок». */
export function TermFields({ term, date, time, remind }: Props) {
  const closesAt = closesAtOf({ term: term.value, date: date.value, time: time.value });
  const remindsAt = remindsAtOf(closesAt);
  return (
    <>
      <Segments
        label="Срок"
        {...term}
        // У готового срока конец не виден из названия: «3 дня» считаются от этой минуты
        hint={closesAt && term.value !== "exact" ? `Опрос завершится ${moment(closesAt)}` : undefined}
        options={[
          { value: "none", label: "Без срока" },
          { value: "hour", label: "1 час" },
          { value: "day", label: "1 день" },
          { value: "3days", label: "3 дня" },
          { value: "week", label: "Неделя" },
          { value: "exact", label: "Точное время" },
        ]}
      />
      {term.value === "exact" && (
        <Row gap={8}>
          <DateInput label="День" required min={today()} max={addDays(today(), 365)} yearArrows={false} {...date} />
          <TimeInput label="Время" required {...time} />
        </Row>
      )}
      {term.value !== "none" && (
        <SettingsRow
          start={<Avatar name="Напомнить перед концом" icon="bell" tone="yellow" shape="square" decorative />}
          title="Напомнить перед концом"
          description={remindsAt ? `Тем, кто не ответил, бот напишет в личные сообщения ${moment(remindsAt)}` : "Бот не успеет напомнить: срок слишком близко или выпадает на ночь"}
        >
          <Switch label="Напомнить перед концом" hideLabel {...remind} checked={remindsAt ? remind.checked : false} disabled={!remindsAt} />
        </SettingsRow>
      )}
    </>
  );
}
