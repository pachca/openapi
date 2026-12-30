import { useEffect } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Dialog, FormDialog, Loading, PeopleSelect, toast, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

type Rules = { approver: { id: string } | null };

function RulesForm({ rules, onClose }: { rules: Rules; onClose: () => void }) {
  const staffResult = useQuery(api.team.list);
  const refresh = useMutation(api.team.refresh);
  // Окно открыто: список сотрудников сверяется с Пачкой, новые появятся в выборе сами
  useEffect(() => {
    void refresh({}).unwrapOr(null); // список останется прежним
  }, [refresh]);
  const save = useMutation(api.settings.save);
  const form = useForm({ approver: rules.approver?.id ?? "" });

  if (staffResult && staffResult.isErr()) return <ErrorScreen error={staffResult.error} />;
  const staff = staffResult?.value;
  const submit = async () => {
    const saveResult = await save({ approver: form.values.approver || null });
    if (saveResult.isErr()) return saveResult;
    toast("Изменения сохранены", { tone: "success" });
  };

  return (
    <FormDialog title="Настройки" submit="Сохранить" onSubmit={submit} onClose={onClose}>
      <PeopleSelect
        label="Кто согласует"
        placeholder="Без согласования"
        options={staff}
        hint="Без согласующего отпуск сразу попадает в календарь. Дей-офф и больничный не согласуют."
        {...form.field("approver")}
      />
    </FormDialog>
  );
}

/** Окно администратора: кто согласует отпуска. */
export function RulesDialog({ onClose }: { onClose: () => void }) {
  const rulesResult = useQuery(api.settings.get);
  if (rulesResult && rulesResult.isErr()) return <ErrorScreen error={rulesResult.error} />;
  const rules = rulesResult?.value;
  if (!rules) {
    return (
      <Dialog title="Настройки" onClose={onClose}>
        <Loading />
      </Dialog>
    );
  }
  return <RulesForm rules={rules} onClose={onClose} />;
}
