import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  addDays,
  ListInput,
  type ListInputItem,
  Button,
  Card,
  Checkbox,
  CopyField,
  DateInput,
  DateRangeInput,
  Field,
  FileInput,
  Form,
  FormDialog,
  Grid,
  Icon,
  IconButton,
  Input,
  List,
  ListItem,
  Loading,
  MultiSelect,
  NumberInput,
  OtpInput,
  PeopleMultiSelect,
  PeopleSelect,
  RadioGroup,
  RangeSlider,
  Row,
  SearchInput,
  Segments,
  Select,
  Slider,
  Stack,
  Switch,
  Textarea,
  TimeInput,
  toast,
  today,
  useForm,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function UseFormExample() {
  const form = useForm({ title: "Монитор", count: 2 as number | null, urgent: false });
  return (
    <Card>
      <Form
        submit="Сохранить"
        disabled={!form.changed}
        onSubmit={() => form.reset(form.values)}
        actions={<Button onClick={() => form.reset()}>Отменить</Button>}
      >
        <Row align="start">
          <Input label="Что купить" required {...form.field("title")} />
          <NumberInput label="Сколько" unit="шт." min={1} {...form.field("count")} />
        </Row>
        <Checkbox label="Срочно" {...form.check("urgent")} />
      </Form>
    </Card>
  );
}

export function FormExample() {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "", reason: "" });

  const submit = async () => {
    const addResult = await add({ title: form.values.title, reason: form.values.reason });
    if (addResult.isErr()) return addResult;
    form.reset();
    toast("Заявка отправлена", { tone: "success" });
  };
  return (
    <Card title="Новая заявка">
      <Form submit="Отправить" onSubmit={submit}>
        <Input label="Что нужно" required maxLength={120} {...form.field("title")} />
        <Textarea label="Зачем" hint="Руководитель увидит это в сообщении" {...form.field("reason")} />
      </Form>
    </Card>
  );
}

export function FormDialogExample() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
        Заявка
      </Button>
      {adding && <NewRequest onClose={() => setAdding(false)} />}
    </>
  );
}

// useForm внутри окна, поэтому каждое открытие начинается с пустой формы
function NewRequest({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "", days: null as number | null });
  return (
    <FormDialog
      title="Новая заявка"
      submit="Создать"
      onSubmit={() => add({ title: form.values.title, days: form.values.days ?? undefined })}
      onClose={onClose}
    >
      <Input label="Название" required {...form.field("title")} />
      <NumberInput label="Когда нужно" unit="дней" min={1} {...form.field("days")} />
    </FormDialog>
  );
}

export function FieldExample() {
  const [stars, setStars] = useState(4);
  return (
    <Field label="Как прошла встреча" hint="Оценку увидит только организатор">
      {[1, 2, 3, 4, 5].map((n) => (
        <IconButton
          key={n}
          icon="star"
          label={`Оценка ${n}`}
          tone={n <= stars ? "primary" : "muted"}
          onClick={() => setStars(n)}
        />
      ))}
    </Field>
  );
}

export function InputExample() {
  const form = useForm({ title: "Монитор 27 дюймов", email: "orlova@", link: "" });
  return (
    <Stack>
      <Input label="Название" required maxLength={120} {...form.field("title")} />
      <Row align="start">
        <Input label="Почта для счёта" type="email" error="Укажите почту целиком" {...form.field("email")} />
        <Input
          label="Ссылка на товар"
          type="url"
          placeholder="https://"
          start={<Icon name="link" />}
          {...form.field("link")}
        />
      </Row>
    </Stack>
  );
}

export function TextareaExample() {
  const [text, setText] = useState(
    "Монитор мигает второй день, работать невозможно. Нужен такой же или 27 дюймов."
  );
  return (
    <Textarea
      label="Что случилось"
      hint="Чем подробнее, тем быстрее поможем"
      maxLength={1000}
      value={text}
      onChange={setText}
    />
  );
}

export function NumberInputExample() {
  const form = useForm({ sum: 48000 as number | null, days: null as number | null });
  return (
    <Row align="start">
      <NumberInput label="Бюджет" unit="₽" min={0} required {...form.field("sum")} />
      <NumberInput
        label="Срок"
        unit="дней"
        min={1}
        max={30}
        hint="Не больше 30 дней"
        {...form.field("days")}
      />
    </Row>
  );
}

export function SearchInputExample() {
  const [query, setQuery] = useState("монитор");
  return (
    // Поиск раздела стоит в шапке (`search` у `Page`), а внутри карточки ищет по её списку
    <Card title="Заявки отдела">
      <SearchInput ariaLabel="Поиск заявок" value={query} onChange={setQuery} />
      <List ariaLabel="Найденные заявки">
        {["Монитор 27 дюймов", "Монитор для переговорной"]
          .filter((title) => title.toLowerCase().includes(query.trim().toLowerCase()))
          .map((title) => (
            <ListItem key={title} title={title} />
          ))}
      </List>
    </Card>
  );
}

export function DateInputExample() {
  const [date, setDate] = useState("2026-12-10");
  return <DateInput label="Когда нужно" required min="2026-12-02" value={date} onChange={setDate} />;
}

export function DateRangeInputExample() {
  const [range, setRange] = useState({ from: "2026-12-28", to: "2027-01-08" });
  return (
    <DateRangeInput
      label="Отпуск"
      hint="Руководитель получит заявку сразу"
      value={range}
      onChange={setRange}
    />
  );
}

export function TimeInputExample() {
  const [time, setTime] = useState("10:00");
  return (
    <TimeInput label="Во сколько прислать сводку" min="08:00" max="20:00" value={time} onChange={setTime} />
  );
}

export function SelectExample() {
  const [kind, setKind] = useState<"vacation" | "dayoff" | "remote" | "">("");
  return (
    <Select
      label="Вид заявки"
      required
      value={kind}
      onChange={setKind}
      options={[
        { value: "vacation", label: "Отпуск", description: "От недели, с согласованием" },
        { value: "dayoff", label: "Отгул", description: "Один день за свой счёт" },
        { value: "remote", label: "Удалённая работа" },
      ]}
    />
  );
}

export function SelectSearchableExample() {
  const [city, setCity] = useState("");
  return (
    <Select
          searchable
      label="Город"
      placeholder="Выберите город"
      value={city}
      onChange={setCity}
      options={{
        msk: "Москва",
        spb: "Санкт-Петербург",
        kzn: "Казань",
        nsk: "Новосибирск",
        ekb: "Екатеринбург",
        nn: "Нижний Новгород",
      }}
    />
  );
}

export function MultiSelectExample() {
  const [topics, setTopics] = useState(["access", "hardware"]);
  return (
    <MultiSelect
      label="О чём уведомлять"
      value={topics}
      onChange={setTopics}
      options={{
        access: "Доступы",
        hardware: "Техника",
        software: "Программы",
        office: "Офис",
        trips: "Командировки",
      }}
    />
  );
}

export function PeopleSelectExample() {
  const [owner, setOwner] = useState("");
  const people = [
    { id: "1", name: "Анна Орлова", description: "Бухгалтер", presence: "online" as const },
    { id: "2", name: "Марат Галеев", description: "Системный администратор", presence: "online" as const },
    { id: "3", name: "Дарья Титова", description: "Дизайнер", presence: "away" as const },
    { id: "4", name: "Игорь Смирнов", description: "Руководитель отдела продаж" },
  ];
  return <PeopleSelect label="Ответственный" required options={people} value={owner} onChange={setOwner} />;
}

export function PeopleMultiSelectExample() {
  const [approvers, setApprovers] = useState(["1", "4"]);
  const people = [
    { id: "1", name: "Анна Орлова", description: "Бухгалтер" },
    { id: "2", name: "Марат Галеев", description: "Системный администратор" },
    { id: "3", name: "Дарья Титова", description: "Дизайнер" },
    { id: "4", name: "Игорь Смирнов", description: "Руководитель отдела продаж" },
  ];
  return (
    <PeopleMultiSelect
      label="Кто согласует"
      hint="Достаточно согласия одного"
      options={people}
      value={approvers}
      onChange={setApprovers}
    />
  );
}

export function CheckboxExample() {
  const form = useForm({ urgent: true, rules: false });
  return (
    <Stack gap={12}>
      <Checkbox label="Срочно" hint="Исполнитель получит сообщение сразу" {...form.check("urgent")} />
      <Checkbox label="Правила закупок прочитаны" required {...form.check("rules")} />
    </Stack>
  );
}

export function SwitchExample() {
  const settingsResult = useQuery(api.settings.get);
  const settings = settingsResult?.isOk() ? settingsResult.value : undefined;
  const setDigest = useMutation(api.settings.setDigest);
  if (settingsResult && settingsResult.isErr()) return <ErrorScreen error={settingsResult.error} />;
  if (settings === undefined) return <Loading />;
  return (
    <Switch
      label="Утренняя сводка"
      hint="По будням в 10:00 бот пишет, что ждёт решения"
      checked={settings.digest}
      onChange={(on) => setDigest({ on })}
    />
  );
}

export function RadioGroupExample() {
  const [access, setAccess] = useState<"all" | "team" | "author">("team");
  return (
    <RadioGroup
      label="Кто видит заявки"
      value={access}
      onChange={setAccess}
      options={[
        { value: "all", label: "Все сотрудники" },
        { value: "team", label: "Отдел", description: "Автор, его коллеги по отделу и согласующие" },
        { value: "author", label: "Только автор" },
      ]}
    />
  );
}

export function SegmentsExample() {
  const [period, setPeriod] = useState<"week" | "month" | "quarter">("month");
  const [days, setDays] = useState<string[]>(["mon", "wed"]);
  return (
    <Stack>
      <Segments
        label="Период отчёта"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "week", label: "Неделя", count: 3 },
          { value: "month", label: "Месяц", count: 12 },
          { value: "quarter", label: "Квартал", count: 40 },
        ]}
      />
      <Segments multiple label="Дни дежурства" value={days} onChange={setDays} options={{ mon: "Пн", tue: "Вт", wed: "Ср", thu: "Чт", fri: "Пт" }} />
    </Stack>
  );
}

export function FileInputExample() {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "", files: [] as File[] });

  // Файлы загружаются до мутации, в базу она пишет их идентификаторы
  const submit = async () => {
    const files = [];
    for (const file of form.values.files) {
      const uploaded = await pachca.files.upload(api.requests.upload, file);
      if (uploaded.isErr()) return uploaded;
      files.push(uploaded.value);
    }
    const addResult = await add({ title: form.values.title, files });
    if (addResult.isErr()) return addResult;
    form.reset();
  };
  return (
    <Card>
      <Form submit="Отправить" onSubmit={submit}>
        <Input label="Договор" required placeholder="Аренда зала" {...form.field("title")} />
        <FileInput
          label="Файлы"
          required
          multiple
          accept=".pdf,.docx"
          maxSize={10 * 1024 * 1024}
          {...form.field("files")}
        />
      </Form>
    </Card>
  );
}

export function SliderExample() {
  const form = useForm({ remind: 24, warn: 80 });
  return (
    <Card title="Напоминания">
      <Stack gap={20}>
        <Slider
          label="Напомнить о сроке за"
          min={1}
          max={72}
          marks={[1, 24, 48, 72]}
          format={(hours) => `${hours} ч`}
          {...form.field("remind")}
        />
        <Slider
          label="Предупредить, когда потрачено"
          min={50}
          max={100}
          step={5}
          format={(share) => `${share}%`}
          {...form.field("warn")}
        />
      </Stack>
    </Card>
  );
}

export function RangeSliderExample() {
  const [sum, setSum] = useState({ from: 10000, to: 150000 });
  return (
    <RangeSlider
      label="Сумма заявки"
      hint="Заявки в этих пределах согласует один руководитель"
      min={0}
      max={200000}
      step={5000}
      minGap={5000}
      marks={[0, 100000, 200000]}
      format={(rubles) => `${rubles.toLocaleString("ru-RU")} ₽`}
      value={sum}
      onChange={setSum}
    />
  );
}

export function CopyFieldExample() {
  return (
    <Stack>
      <CopyField
        label="Адрес для календаря"
        hint="Вставьте его в свой календарь, чтобы видеть сроки заявок"
        value="https://example.com/calendar/requests.ics"
      />
      <CopyField label="Номер счёта" mono value="INV-2026-00142" />
    </Stack>
  );
}

export function OtpInputExample() {
  const [code, setCode] = useState("");
  const check = useMutation(api.codes.check);
  // Отказ мутации поле покажет под ячейками и сотрёт код, принятый код станет зелёным
  return <OtpInput label="Код из СМС" hint="Шесть цифр, код можно вставить целиком" value={code} onChange={setCode} onComplete={(done) => check({ code: done })} />;
}

export function DateInputInlineExample() {
  const [date, setDate] = useState(addDays(today(), 2));
  // Близкие даты: стрелки года не нужны, Shift+PageDown всё равно листает год
  return <DateInput inline label="Дата приёма" value={date} onChange={setDate} min={today()} max={addDays(today(), 60)} yearArrows={false} />;
}

export function ListInputExample() {
  const form = useForm({
    options: [] as ListInputItem[],
    quiz: [
      { id: "mon", label: "В понедельник", correct: true },
      { id: "fri", label: "В пятницу" },
      { id: "sat", label: "В субботу" },
    ] as ListInputItem[],
  });
  return (
    <Grid min={300}>
      <ListInput label="Варианты ответа" required images max={6} hint="Картинку можно приложить к тексту или оставить вместо него" {...form.field("options")} />
      <ListInput label="Варианты викторины" correct="one" hint="Отметьте слева правильный ответ" {...form.field("quiz")} />
    </Grid>
  );
}
