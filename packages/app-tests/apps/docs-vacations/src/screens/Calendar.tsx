import { useEffect, useState } from "react";
import { useMatch, useNavigate } from "@tanstack/react-router";
import { useAction, useQuery } from "@pachca/app-react";
import { ErrorScreen, addDays, Button, calendarRange, Calendar, Loading, MultiSelect, Page, SearchInput, Switch, today, Toolbar, type CalendarView } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { overlap } from "../../shared/dates";
import { kindOf, KINDS, type Kind } from "../../shared/kinds";
import { useMe } from "../useMe";
import { Employee } from "./Employee";
import { NewVacation } from "./NewVacation";
import { RulesDialog } from "./Rules";
import { Vacation } from "./Vacation";
import { tagColor } from "../tagColor";

const kindOptions = Object.entries(KINDS).map(([value, { name }]) => ({ value: value as Kind, label: name }));
// Легенда под календарём: цвет вида и штриховка ждущих согласования
const legend = [...Object.values(KINDS).map(({ name, tone }) => ({ label: name, tone })), { label: "Ждёт согласования", tone: "gray" as const, pending: true }];
// Имя в поиске находят без оглядки на регистр и на «ё»
const plain = (text: string) => text.trim().toLowerCase().replaceAll("ё", "е");

/** Дни периода, когда отсутствуют двое и больше: их числа в шапке календаря красные. */
function clashes(entries: { owner: string; from: string; to: string }[], range: { from: string; to: string }): string[] {
  const away = new Map<string, Set<string>>();
  for (const x of entries) {
    for (let day = x.from > range.from ? x.from : range.from; day <= x.to && day <= range.to; day = addDays(day, 1)) {
      away.set(day, (away.get(day) ?? new Set()).add(x.owner));
    }
  }
  return [...away].filter(([, owners]) => owners.size > 1).map(([day]) => day).sort();
}

export function CalendarScreen() {
  const meResult = useMe();
  const navigate = useNavigate();
  const [date, setDate] = useState(today());
  const [view, setView] = useState<CalendarView>("2weeks");
  const [search, setSearch] = useState("");
  // Пустой отбор показывает всех
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [pendingOnly, setPendingOnly] = useState(false);
  const allTagsResult = useQuery(api.tags.list);
  const settingsResult = useQuery(api.settings.get);
  const syncTags = useAction(api.tags.sync);
  useEffect(() => {
    void syncTags({}).unwrapOr(null); // теги останутся прежними, шкала работает и без них
  }, [syncTags]);
  const range = calendarRange(date, view);
  const vacationsResult = useQuery(api.vacations.inRange, range);
  const vacations = vacationsResult?.isOk() ? vacationsResult.value : undefined;
  const [adding, setAdding] = useState(false);
  const [rules, setRules] = useState(false);
  const [person, setPerson] = useState<{ id: string; name: string; src?: string; tags: string[] }>();
  const entriesResult = useQuery(api.vacations.ofPerson, person ? { owner: person.id } : "skip");
  // Запись открыта по адресу: из календаря, из карточки сотрудника или по кнопке в сообщении бота
  const openId = useMatch({ from: "/vacations/$id", shouldThrow: false })?.params.id;
  const openResult = useQuery(api.vacations.get, openId ? { id: Number(openId) as Id<"vacations"> } : "skip");
  const open = openResult?.isOk() ? openResult.value : undefined;
  // Запись вне видимых дней: календарь идёт к ней, и после переноса дат тоже
  useEffect(() => {
    if (open && !overlap(open, range)) setDate(open.from);
  }, [open?._id, open?.from]);

  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const me = meResult?.value;
  if (allTagsResult && allTagsResult.isErr()) return <ErrorScreen error={allTagsResult.error} />;
  const allTags = allTagsResult?.value;
  if (settingsResult && settingsResult.isErr()) return <ErrorScreen error={settingsResult.error} />;
  const settings = settingsResult?.value;
  if (vacationsResult && vacationsResult.isErr()) return <ErrorScreen error={vacationsResult.error} />;
  if (entriesResult && entriesResult.isErr()) return <ErrorScreen error={entriesResult.error} />;
  const entries = entriesResult?.value;
  if (openResult && openResult.isErr()) return <ErrorScreen error={openResult.error} />;
  if (me === undefined) return <Loading />;

  const sorted = [...(vacations ?? [])].sort((a, b) => a.from.localeCompare(b.from) || a.ownerName.localeCompare(b.ownerName));
  const tagged = sorted.filter((x) => !tags.length || x.ownerTags.some((tag) => tags.includes(tag)));
  const kinded = tagged.filter((x) => !kinds.length || kinds.includes((x.kind ?? "vacation") as Kind));
  const found = kinded.filter((x) => plain(x.ownerName).includes(plain(search)));
  const waiting = found.filter((x) => x.state === "pending");
  const shown = pendingOnly ? waiting : found;
  // Строка на сотрудника, которого не будет хотя бы день из видимых, по порядку первых отсутствий
  const people = [...new Map(shown.map((x) => [x.owner, { id: x.owner, name: x.ownerName, src: x.ownerPhoto }])).values()];
  const bars =
    vacations &&
    shown.map((x) => {
      const { name, tone, icon } = kindOf(x.kind);
      // Ждущий отпуск в цвете вида, но штрихованный и с часами: его ещё могут отклонить
      const pending = x.state === "pending";
      return { id: x._id, row: x.owner, start: x.from, end: x.to, tone, icon: pending ? ("clock" as const) : icon, pending, title: name, text: x.comment ?? "" };
    });
  const clash = vacations && clashes(shown, range);
  const show = (id: Id<"vacations">) => navigate({ to: "/vacations/$id", params: { id: String(id) } });
  const close = () => navigate({ to: "/" });

  return (
    // Экран у приложения один: в шапке поиск и «Настройки», главная кнопка стоит в шапке календаря рядом с выбором вида
    <Page
      search={<SearchInput value={search} onChange={setSearch} ariaLabel="Поиск сотрудника" />}
      actions={
        settings?.canEdit && (
          <Button icon="settings" onClick={() => setRules(true)}>
            Настройки
          </Button>
        )
      }
    >
      {/* Все отборы слева: виды и теги выпадающими списками, «только ждущие» переключателем */}
      <Toolbar>
        <MultiSelect label="Виды отсутствия" placeholder="Все виды" options={kindOptions} value={kinds} onChange={setKinds} />
        <MultiSelect
          label="Теги"
          searchable
          placeholder="Все теги"
          // Кружок тега как у `Tag`: цвета тегов сотрудника в API нет
          options={allTags?.map((tag) => ({ value: tag, label: tag, color: tagColor(tag) }))}
          value={tags}
          onChange={setTags}
        />
        <Switch label="Только на согласовании" checked={pendingOnly} onChange={setPendingOnly} />
      </Toolbar>
      <Calendar
        ariaLabel="Отпуска"
        date={date}
        onDateChange={setDate}
        view={view}
        onViewChange={setView}
        rowsLabel="Сотрудник"
        rows={people}
        onRowClick={(row) => setPerson({ ...row, tags: sorted.find((x) => x.owner === row.id)?.ownerTags ?? [] })}
        events={bars}
        onOpen={(bar) => show(bar.id)}
        empty={
          pendingOnly
            ? "Отпусков на согласовании нет"
            : plain(search)
              ? "В эти дни отсутствий с таким именем нет"
              : kinds.length || tags.length
                ? "По этому отбору никого нет"
                : "В эти дни все на месте"
        }
        // Дни, когда отсутствуют двое и больше: числа в шапке красные, подпись в легенде
        warnDays={clash}
        legend={clash?.length ? [...legend, { label: "Отсутствуют несколько человек", warn: true }] : legend}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Добавить
          </Button>
        }
      />

      {adding && (
        <NewVacation
          me={me.id}
          onClose={(from) => {
            setAdding(false);
            if (from) setDate(from);
          }}
        />
      )}
      {rules && <RulesDialog onClose={() => setRules(false)} />}
      {person && !openId && <Employee person={person} entries={entries} own={person.id === me.id} onOpen={show} onClose={() => setPerson(undefined)} />}
      {openId && (
        <Vacation
          key={openId}
          vacation={open}
          me={me.id}
          // Открытая из карточки сотрудника запись возвращает в неё
          {...(person && { onBack: close })}
          // Имя в записи открывает карточку сотрудника
          onPerson={(x) => {
            setPerson(person ?? { id: x.owner, name: x.ownerName, src: x.ownerPhoto, tags: x.ownerTags });
            close();
          }}
          onClose={() => {
            close();
            setPerson(undefined);
          }}
        />
      )}
    </Page>
  );
}
