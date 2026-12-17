import { useEffect, useState } from "react";
import { useAction, useQuery } from "@pachca/app-react";
import { Button, calendarRange, Calendar, Loading, MultiSelect, Page, SearchInput, today, Toolbar, type CalendarView } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { overlap } from "../../shared/dates";
import { kindOf, KINDS, type Kind } from "../../shared/kinds";
import { useMe } from "../useMe";
import { Employee } from "./Employee";
import { NewVacation } from "./NewVacation";
import { Vacation } from "./Vacation";
import { tagColor } from "../tagColor";

const kindOptions = Object.entries(KINDS).map(([value, { name }]) => ({ value: value as Kind, label: name }));
// Имя в поиске находят без оглядки на регистр и на «ё»
const plain = (text: string) => text.trim().toLowerCase().replaceAll("ё", "е");

export function CalendarScreen() {
  const me = useMe();
  const [date, setDate] = useState(today());
  const [view, setView] = useState<CalendarView>("2weeks");
  const [search, setSearch] = useState("");
  // Пустой отбор показывает всех
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const allTags = useQuery(api.tags.list);
  const syncTags = useAction(api.tags.sync);
  useEffect(() => {
    syncTags({}).catch(() => {}); // теги останутся прежними, шкала работает и без них
  }, [syncTags]);
  const range = calendarRange(date, view);
  const vacations = useQuery(api.vacations.inRange, range);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<Id<"vacations">>();
  const [person, setPerson] = useState<{ id: string; name: string; src?: string; tags: string[] }>();
  const entries = useQuery(api.vacations.ofPerson, person ? { owner: person.id } : "skip");

  if (me === undefined) return <Loading />;

  const sorted = [...(vacations ?? [])].sort((a, b) => a.from.localeCompare(b.from) || a.ownerName.localeCompare(b.ownerName));
  const tagged = sorted.filter((x) => !tags.length || x.ownerTags.some((tag) => tags.includes(tag)));
  const kinded = tagged.filter((x) => !kinds.length || kinds.includes((x.kind ?? "vacation") as Kind));
  const shown = kinded.filter((x) => plain(x.ownerName).includes(plain(search)));
  // Строка на сотрудника, которого не будет хотя бы день из видимых, по порядку первых отсутствий
  const people = [...new Map(shown.map((x) => [x.owner, { id: x.owner, name: x.ownerName, src: x.ownerPhoto }])).values()];
  const bars =
    vacations &&
    shown.map((x) => {
      const { name, tone, icon } = kindOf(x.kind);
      return { id: x._id, row: x.owner, start: x.from, end: x.to, tone, icon, title: name, text: x.comment ?? "" };
    });
  // Запись из карточки сотрудника бывает вне видимых дней
  const fromCard = person && entries?.map((x) => ({ ...x, ownerName: person.name, ownerPhoto: person.src })).find((x) => x._id === openId);
  const open = sorted.find((x) => x._id === openId) ?? fromCard;

  return (
    // Экран у приложения один: в шапке только поиск, главная кнопка стоит в шапке календаря рядом с выбором вида
    <Page search={<SearchInput value={search} onChange={setSearch} ariaLabel="Поиск сотрудника" />}>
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
      </Toolbar>
      <Calendar
        ariaLabel="Отпуска и dayoff"
        date={date}
        onDateChange={setDate}
        view={view}
        onViewChange={setView}
        rowsLabel="Сотрудник"
        rows={people}
        onRowClick={(row) => setPerson({ ...row, tags: sorted.find((x) => x.owner === row.id)?.ownerTags ?? [] })}
        events={bars}
        onOpen={(bar) => setOpenId(bar.id)}
        empty={plain(search) ? "В эти дни отсутствий с таким именем нет" : kinds.length || tags.length ? "По этому отбору никого нет" : "В эти дни все на месте"}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Добавить
          </Button>
        }
      />

      {adding && (
        <NewVacation
          onClose={(from) => {
            setAdding(false);
            if (from) setDate(from);
          }}
        />
      )}
      {person && !open && <Employee person={person} entries={entries} own={person.id === me.id} onOpen={setOpenId} onClose={() => setPerson(undefined)} />}
      {open && (
        <Vacation
          vacation={open}
          own={open.owner === me.id}
          // Отпуск переехал на другие дни: календарь идёт за ним, и панель остаётся на нём
          onSaved={(from, to) => !overlap({ from, to }, range) && setDate(from)}
          // Открытая из карточки сотрудника запись возвращает в неё
          {...(person && { onBack: () => setOpenId(undefined) })}
          // Имя в записи открывает карточку сотрудника
          onPerson={() => {
            setPerson(person ?? { id: open.owner, name: open.ownerName, src: open.ownerPhoto, tags: sorted.find((x) => x.owner === open.owner)?.ownerTags ?? [] });
            setOpenId(undefined);
          }}
          onClose={() => {
            setOpenId(undefined);
            setPerson(undefined);
          }}
        />
      )}
    </Page>
  );
}
