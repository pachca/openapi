import { useRef } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, addDays, Banner, DateRangeInput, FormDialog, Select, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { KINDS } from "../../shared/kinds";

const kinds = Object.entries(KINDS).map(([value, { name }]) => ({ value, label: name }));

/** Значения полей: пустые для новой записи, из записи при редактировании. */
export const valuesOf = (vacation?: { kind?: string; from: string; to: string; comment?: string }) => ({
  kind: vacation?.kind ?? "vacation",
  from: vacation?.from ?? "",
  to: vacation?.to ?? "",
  comment: vacation?.comment ?? "",
});

/** Три имени, остальных числом: «Анна Смирнова, Лев Ковалёв и ещё 2». */
const namesOf = (names: string[]) => (names.length > 3 ? `${names.slice(0, 3).join(", ")} и ещё ${names.length - 3}` : names.join(", "));

type Props = {
  form: ReturnType<typeof useForm<ReturnType<typeof valuesOf>>>;
  /** Кто заполняет: его записи в предупреждение не попадают */
  me: string;
  /** Запись, которую меняют */
  except?: Id<"vacations">;
};

/** Поля записи: для окна новой и для редактирования в панели. Подсказывают, кто согласует отпуск и кого в эти дни не будет. */
export function VacationFields({ form, me, except }: Props) {
  const rulesResult = useQuery(api.settings.get);
  const { kind, from, to } = form.values;
  const vacation = kind === "vacation";
  // Запрос берёт до 42 дней: для предупреждения хватит начала периода
  const period = from && to ? { from, to: to < addDays(from, 41) ? to : addDays(from, 41) } : undefined;
  const othersResult = useQuery(api.vacations.inRange, period ?? "skip");
  if (rulesResult && rulesResult.isErr()) return <ErrorScreen error={rulesResult.error} />;
  const rules = rulesResult?.value;
  if (othersResult && othersResult.isErr()) return <ErrorScreen error={othersResult.error} />;
  const others = othersResult?.value;
  const names = [...new Set(others?.filter((x) => x.owner !== me && x._id !== except).map((x) => x.ownerName))];

  return (
    <>
      <Select
        label="Что это"
        required
        options={kinds}
        hint={vacation && rules?.approver && rules.approver.id !== me ? `Отпуск согласует ${rules.approver.name}` : undefined}
        {...form.field("kind")}
      />
      <DateRangeInput
        label="Первый и последний день"
        required
        min="2000-01-01"
        max="2099-12-31"
        value={{ from, to }}
        onChange={form.set}
      />
      {names.length > 0 && <Banner tone="yellow">В эти дни уже отсутствуют: {namesOf(names)}</Banner>}
      <Textarea label="Комментарий" rows={2} maxLength={500} hint="Увидят в статусе и когда напишут вам, пока вас нет" {...form.field("comment")} />
    </>
  );
}

/** `onClose` получает первый день, если запись добавили, пока окно было открыто. */
export function NewVacation({ me, onClose }: { me: string; onClose: (from?: string) => void }) {
  const add = useMutation(api.vacations.add);
  const form = useForm(valuesOf());
  const added = useRef<string>(undefined);

  const submit = async () => {
    const addResult = await add({ ...form.values, offset: new Date().getTimezoneOffset() });
    if (addResult.isErr()) return addResult;
    added.current = form.values.from;
  };

  return (
    <FormDialog title="Новое отсутствие" submit="Добавить" onSubmit={submit} onClose={() => onClose(added.current)}>
      <VacationFields form={form} me={me} />
    </FormDialog>
  );
}
