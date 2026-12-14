import { useState } from "react";
import {
  BarChart,
  Board,
  Button,
  Calendar,
  Card,
  DateRangeInput,
  IconButton,
  Input,
  List,
  LoadMore,
  Menu,
  MultiSelect,
  NumberInput,
  RadioGroup,
  RangeSlider,
  Select,
  Slider,
  Switch,
  Table,
  Tabs,
  Segments,
  confirm,
  toast,
  useForm,
  type IconName,
  type Option,
  type Options,
  type PersonOption,
  type CalendarEvent,
  type Tone,
} from "../src/ui/index.ts";

type Eq<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const is = <T extends true>(_: T) => {};
type Status = "new" | "done";
interface Item {
  _id: string;
  title: string;
  status: Status;
}
declare const items: Item[] | undefined;
interface Booking extends CalendarEvent {
  room: string;
}
declare const bookings: Booking[] | undefined;
interface Worker {
  id: number;
  name: string;
  team: string;
}
const STATUS: Record<Status, string> = { new: "Новая", done: "Готово" };
const TONES: Record<Status, Tone> = { new: "blue", done: "green" };
const list: Option<Status>[] = [{ value: "new", label: "Новая" }];
const options: Options<Status> = list;
const people: PersonOption[] = [{ id: "1", name: "Анна Орлова", src: null }];
const icon: IconName = "plus";

export function Types() {
  const [status, setStatus] = useState<Status | "">("");
  const [picked, setPicked] = useState<Status[]>([]);
  const [tab, setTab] = useState<Status>("new");
  const form = useForm({ title: "", status: "" as Status | "", days: null as number | null, urgent: false, from: "", to: "", tags: [] as Status[] });
  is<Eq<typeof form.values.days, number | null>>(true);
  is<Eq<typeof form.changed, boolean>>(true);
  form.set("days", 3);
  form.set({ from: "2026-12-02", to: "2026-12-03" });
  // @ts-expect-error такого поля в форме нет
  form.field("name");
  // @ts-expect-error значение другого вида
  form.set("days", "3");
  is<Eq<ReturnType<typeof confirm>, Promise<boolean>>>(true);
  toast("Готово", { tone: "success", action: { label: "Отменить", onClick: () => {} } });
  toast("Подсказка", { tone: "help", description: "Что делать дальше" });
  toast("Сведения", { tone: "info" });
  // @ts-expect-error такого значка нет
  const wrong: IconName = "no-such-icon";

  return (
    <>
      <Input label="Название" {...form.field("title")} />
      {/* @ts-expect-error без подписи поля не бывает */}
      <Input value="" onChange={() => {}} />
      {/* @ts-expect-error без подписи кнопки из значка не бывает */}
      <IconButton icon={icon} />
      <IconButton icon="x" label="Убрать адрес" size={36} tone="default" />
      <Button variant="ghost" icon="trash" danger>Удалить бота</Button>
      {/* @ts-expect-error красной кнопку делает danger, а не variant */}
      <Button variant="danger">Удалить</Button>
      {/* @ts-expect-error у переключателя красного вида нет */}
      <Segments danger multiple label="Дни" value={["a"]} onChange={() => {}} options={{ a: "А", b: "Б" }} />
      <Card title="Заявка" back={<a href="/requests" />} footer={<Button variant="ghost" icon="book-open">Документация</Button>} />
      <NumberInput label="Дни" {...form.field("days")} />
      {/* @ts-expect-error поле числа не для строки */}
      <NumberInput label="Название" {...form.field("title")} />
      <Select label="Состояние" options={STATUS} {...form.field("status")} />
      <Select label="Состояние" options={options} value={status} onChange={setStatus} />
      <Select label="Состояние" options={list} value={status} onChange={(next) => is<Eq<typeof next, Status>>(true)} />
      <Select searchable label="Состояние" options={STATUS} value={status} onChange={setStatus} />
      <MultiSelect label="Состояния" options={STATUS} {...form.field("tags")} />
      <RadioGroup label="Состояние" options={STATUS} value={status} onChange={setStatus} />
      <Segments label="Состояние" options={{ ...STATUS }} value={status} onChange={setStatus} />
      <Segments multiple label="Состояния" options={[{ value: "new", label: "Новые", count: 2 }]} value={picked} onChange={setPicked} />
      <Tabs ariaLabel="Заявки" items={[{ value: "new", label: "Новые", count: 2 }]} value={tab} onChange={setTab} />
      <Switch label="Срочно" {...form.check("urgent")} />
      <DateRangeInput label="Отпуск" value={{ from: form.values.from, to: form.values.to }} onChange={form.set} />
      <Menu trigger={<IconButton icon="ellipsis" label="Ещё" />} items={[{ group: "Сортировка" }, { label: "Сначала новые", checked: true }, "divider", picked.length > 0 && { label: "Удалить", danger: true, onSelect: () => confirm({ title: "Удаление", confirm: "Удалить" }) }, "divider"]} />
      <Table ariaLabel="Заявки" rows={items} rowKey={(row) => row._id} onOpen={(row) => is<Eq<typeof row, Item>>(true)} columns={[{ title: "Название", cell: (row) => row.title }]} />
      <List ariaLabel="Заявки" hasMore onLoadMore={() => {}} more="button" />
      {/* @ts-expect-error продолжение открывается прокруткой или кнопкой */}
      <List ariaLabel="Заявки" hasMore onLoadMore={() => {}} more="pages" />
      <Table
        ariaLabel="Заявки"
        rows={items}
        rowKey={(row) => row._id}
        columns={[{ title: "Название", cell: (row) => row.title }]}
        hasMore
        onLoadMore={async () => {}}
        selected={[]}
        onSelectedChange={() => {}}
        selectedActions={<IconButton icon="trash" label="Удалить" />}
      />
      <LoadMore hasMore onLoadMore={() => {}} more="button" />
      {/* @ts-expect-error без обработчика продолжения не бывает */}
      <LoadMore hasMore />
      <Board
        ariaLabel="Заявки"
        items={items}
        columns={[{ id: "new", title: STATUS.new, tone: TONES.new }]}
        columnOf={(item) => item.status}
        itemKey={(item) => item._id}
        card={(item) => item.title}
        onMove={async (item, column) => is<Eq<[typeof item, typeof column], [Item, string]>>(true)}
      />
      <BarChart ariaLabel="Заявки" data={items} category={(row) => row.title} series={[{ label: "Заявки", value: (row) => row.title.length }]} onClick={(row) => is<Eq<typeof row, Item>>(true)} />
      {/* @ts-expect-error у графика есть подпись для диктора */}
      <BarChart data={items} category={(row) => row.title} series={[]} />
      <Calendar ariaLabel="Бронь" date="2026-12-01" onDateChange={() => {}} events={bookings} onOpen={(event) => is<Eq<typeof event, Booking>>(true)} />
      <Calendar
        ariaLabel="Отпуска"
        date="2026-12-01"
        onDateChange={() => {}}
        rows={[{ id: 1, name: "Анна Орлова", team: "Продажи" }] satisfies Worker[]}
        events={[]}
        onDayClick={({ row, date }) => is<Eq<[typeof row, typeof date], [Worker | undefined, string]>>(true)}
      />
      <Slider label="Громкость" value={form.values.days ?? 0} onChange={(next) => form.set("days", next)} />
      {/* @ts-expect-error у ползунка есть подпись */}
      <Slider value={1} onChange={() => {}} />
      <RangeSlider label="Цена" value={{ from: 0, to: 10 }} onChange={(next) => is<Eq<typeof next, { from: number; to: number }>>(true)} />
      {people.length}
      {wrong}
    </>
  );
}
