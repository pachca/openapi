import { ErrorScreen } from "@pachca/app-react/ui";
import { createContext, useContext, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  DateRangeInput,
  Dialog,
  EmojiIcon,
  Empty,
  FormDialog,
  Icon,
  Input,
  List,
  ListItem,
  Loading,
  NumberInput,
  PeopleMultiSelect,
  RadioGroup,
  Text,
  Textarea,
  toast,
  today,
  useForm,
} from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { CUSTOM_EMOJI, LIMITS, MODES, MODE_HINTS, routeLine } from "../shared/requests";

/** С чего открыть окно: с выбора типа, сразу с формы типа или с полями прежней заявки («Подать заново»). */
export type Draft = {
  type?: Id<"types">;
  custom?: boolean;
  title?: string;
  text?: string;
  startsOn?: string;
  endsOn?: string;
  sum?: number;
};

export const NewRequestContext = createContext<(draft?: Draft) => void>(() => {});

/** Открыть окно новой заявки с любого экрана: пустое или с полями прежней заявки. */
export const useNewRequest = () => useContext(NewRequestContext);

type Type = NonNullable<(typeof api.types.list)["_return"]>[number];

/** После отправки заявка открывается панелью: сотрудник сразу видит, у кого она. */
function useSubmit(onClose: () => void) {
  const create = useMutation(api.requests.create);
  const navigate = useNavigate();
  return async (args: Parameters<typeof create>[0]) => {
    const idResult = await create(args);
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    onClose();
    toast("Заявка отправлена на согласование", { tone: "success" });
    await navigate({ to: "/requests/$id", params: { id: String(id) } });
  };
}

/** Типовая заявка: поля задал администратор, согласующих сотрудник только видит. */
function TypedForm({ type, draft, onClose }: { type: Type; draft: Draft; onClose: () => void }) {
  const submit = useSubmit(onClose);
  const form = useForm({ from: draft.startsOn ?? today(), to: draft.endsOn ?? today(), sum: draft.sum ?? (null as number | null), text: draft.text ?? "" });
  const { from, to, sum, text } = form.values;
  // Без дат и суммы в заявке остаётся один текст: он и есть заявка
  const onlyText = !type.dates && !type.sum;

  return (
    <FormDialog
      title={`${type.emoji} ${type.title}`}
      submit="Отправить"
      onClose={onClose}
      onSubmit={() => submit({ type: type.id, text: text || undefined, ...(type.dates && { startsOn: from, endsOn: to }), ...(type.sum && sum !== null && { sum }) })}
    >
      {type.dates && <DateRangeInput label="Даты" required value={{ from: from, to: to }} onChange={(range) => form.set(range)} />}
      {type.sum && <NumberInput label="Сумма" required min={1} max={LIMITS.sum} unit="₽" {...form.field("sum")} />}
      <Textarea label={onlyText ? "Что нужно" : "Комментарий"} required={onlyText} maxLength={LIMITS.text} {...form.field("text")} />
      <Text tone="muted" size="sm">
        {routeLine(type.mode, type.approvers.map((a) => a.name))}
      </Text>
    </FormDialog>
  );
}

/** Своя заявка: сотрудник сам пишет, что согласовать, и называет согласующих. */
function CustomForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const meResult = useQuery(api.people.me);
  const peopleResult = useQuery(api.people.list);
  const submit = useSubmit(onClose);
  const form = useForm({ title: draft.title ?? "", text: draft.text ?? "", approvers: [] as string[], mode: "chain" });
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  const me = meResult?.value;
  if (peopleResult && peopleResult.isErr()) return <ErrorScreen error={peopleResult.error} />;
  const people = peopleResult?.value;
  const { title, text, approvers, mode } = form.values;

  return (
    <FormDialog title="Своя заявка" submit="Отправить" onClose={onClose} onSubmit={() => submit({ title, text: text || undefined, approvers, mode })}>
      <Input label="Что согласовать" required maxLength={LIMITS.title} placeholder="Оплатить курс по аналитике" {...form.field("title")} />
      <Textarea label="Подробности" maxLength={LIMITS.text} {...form.field("text")} />
      <PeopleMultiSelect
        label="Кто согласует"
        required
        hint={approvers.length > 1 && mode === "chain" && "Заявка пойдёт по ним в том порядке, в каком вы их выбрали"}
        options={people?.filter((p) => p.id !== me?.id)}
        {...form.field("approvers")}
      />
      {approvers.length > 1 && (
        <RadioGroup
          label="Порядок"
          options={Object.entries(MODES).map(([value, label]) => ({ value, label, description: MODE_HINTS[value] }))}
          {...form.field("mode")}
        />
      )}
    </FormDialog>
  );
}

export function NewRequest({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const typesResult = useQuery(api.types.list, {});
  const settingsResult = useQuery(api.settings.get);
  const types = typesResult?.isOk() ? typesResult.value : undefined;
  const settings = settingsResult?.isOk() ? settingsResult.value : undefined;
  const [picked, setPicked] = useState<Id<"types"> | "custom" | undefined>(draft.custom ? "custom" : draft.type);
  if (settingsResult && settingsResult.isErr()) return <ErrorScreen error={settingsResult.error} />;
  if (typesResult && typesResult.isErr()) return <ErrorScreen error={typesResult.error} />;

  if (types === undefined || settings === undefined) {
    return (
      <Dialog title="Новая заявка" onClose={onClose}>
        <Loading />
      </Dialog>
    );
  }
  const type = types.find((t) => t.id === picked);
  if (type) return <TypedForm type={type} draft={draft} onClose={onClose} />;
  // Типов ещё нет: выбирать не из чего, сразу своя заявка
  if (settings.custom && (picked === "custom" || types.length === 0)) return <CustomForm draft={draft} onClose={onClose} />;

  return (
    <Dialog title="Новая заявка" onClose={onClose}>
      {types.length === 0 ? (
        <Empty icon="clipboard-list" title="Подавать пока нечего" description="Типы заявок добавляет администратор пространства в разделе «Настройки»" />
      ) : (
        <List ariaLabel="Что нужно согласовать" plain>
          {types.map((t) => (
            <ListItem
              key={t.id}
              start={<EmojiIcon emoji={t.emoji} />}
              title={t.title}
              description={t.hint ?? routeLine(t.mode, t.approvers.map((a) => a.name))}
              end={<Icon name="chevron-right" />}
              onClick={() => setPicked(t.id)}
            />
          ))}
          {settings.custom && (
            <ListItem
              start={<EmojiIcon emoji={CUSTOM_EMOJI} />}
              title="Своя заявка"
              description="Согласующих выбираете сами"
              end={<Icon name="chevron-right" />}
              onClick={() => setPicked("custom")}
            />
          )}
        </List>
      )}
    </Dialog>
  );
}
