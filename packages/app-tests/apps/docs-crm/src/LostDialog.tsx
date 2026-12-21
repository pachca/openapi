import { useMutation } from "@pachca/app-react";
import { FormDialog, Textarea, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { LIMITS } from "../shared/deals";

/** Отказ без причины не проходит: по причинам потом видно, где теряем клиентов. */
export function LostDialog({ id, onClose }: { id: Id<"deals">; onClose: () => void }) {
  const move = useMutation(api.deals.move);
  const form = useForm({ reason: "" });
  return (
    <FormDialog title="Отказ по сделке" submit="Перенести в «Отказ»" danger onSubmit={() => move({ id, stage: "lost", reason: form.values.reason })} onClose={onClose}>
      <Textarea label="Причина" required autoFocus maxLength={LIMITS.reason} hint="Например, выбрали другого поставщика или нет бюджета" {...form.field("reason")} />
    </FormDialog>
  );
}
