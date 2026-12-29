import { useMutation } from "@pachca/app-react";
import { Banner, FormDialog, toast, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk/server";
import { api } from "../../_generated/api";
import { closesAtOf, remindsAtOf, TermFields, termValues } from "../TermFields";
import { moment } from "../time";

interface Props {
  id: Id<"polls">;
  /** Опрос завершён: окно открывает его заново */
  closed: boolean;
  closesAt?: number;
  /** Стоит ли у опроса напоминание перед концом */
  reminds: boolean;
  /** Итоги скрыты, пока опрос идёт: открытый заново опрос скроет их снова */
  hides: boolean;
  onClose: () => void;
}

/** Новый срок идущему опросу или завершённому, который открывают заново. Голоса остаются на месте. */
export function Deadline({ id, closed, closesAt, reminds, hides, onClose }: Props) {
  const reschedule = useMutation(api.manage.reschedule);
  // Идущий опрос начинает со своего срока, завершённый с суток: чаще всего его открывают, чтобы добрать голоса
  const form = useForm({ ...(closed ? termValues(undefined, "day") : termValues(closesAt)), autoRemind: closed || !closesAt || reminds });
  const next = closesAtOf(form.values);

  return (
    <FormDialog
      // Шесть сроков стоят в один ряд: в окне обычной ширины последний уходил на вторую строку
      size="lg"
      title={closed ? "Открыть заново" : "Изменить срок"}
      submit={closed ? "Открыть" : "Сохранить"}
      disabled={!closed && !form.changed}
      onClose={onClose}
      onSubmit={async () => {
        const rescheduleResult = await reschedule({ id, closesAt: next, autoRemind: form.values.autoRemind && remindsAtOf(next) !== null });
        if (rescheduleResult.isErr()) return rescheduleResult;
        const until = next ? `до ${moment(next)}` : "без срока";
        toast(closed ? `Опрос снова открыт, ${until}` : `Срок изменён: ${until}`, { tone: "success" });
      }}
    >
      {closed && (
        <Banner>
          Голоса останутся на месте. Кто не успел ответить, сможет это сделать.
          {hides ? " Итоги снова скроются до конца опроса." : ""}
        </Banner>
      )}
      <TermFields term={form.field("term")} date={form.field("date")} time={form.field("time")} remind={form.check("autoRemind")} />
    </FormDialog>
  );
}
