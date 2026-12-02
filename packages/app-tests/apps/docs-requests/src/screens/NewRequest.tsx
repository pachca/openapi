import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Card, DateInput, Form, Loading, PeopleSelect, Row, Select, Textarea, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { today } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";

export function NewRequestScreen() {
  const me = useQuery(api.approvers.me);
  const approvers = useQuery(api.approvers.list);
  const create = useMutation(api.requests.create);
  const navigate = useNavigate();
  const form = useForm({ kind: Object.keys(KINDS)[0]!, startsOn: today(), endsOn: today(), approver: "", comment: "" });
  const { startsOn, endsOn, comment } = form.values;

  const submit = async () => {
    await create({ ...form.values, comment: comment || undefined });
    await navigate({ to: "/requests" });
  };

  if (me === undefined || approvers === undefined) return <Loading />;
  const others = approvers.filter((a) => a.userId !== me.id);

  return (
    <Card title="Новая заявка" className="form">
      <Form submit="Отправить на согласование" onSubmit={submit} disabled={others.length === 0}>
        <Select label="Тип" options={KINDS} {...form.field("kind")} />
        <Row align="start">
          <DateInput
            label="С какого дня"
            required
            min={today()}
            value={startsOn}
            onChange={(day) => form.set({ startsOn: day, endsOn: endsOn < day ? day : endsOn })}
          />
          <DateInput label="По какой день" required min={startsOn} {...form.field("endsOn")} />
        </Row>
        <PeopleSelect
          label="Кто согласует"
          required
          hint={others.length === 0 && "Согласующих добавляет администратор пространства в разделе «Настройки»"}
          options={others.map((a) => ({ id: a.userId, name: a.name }))}
          {...form.field("approver")}
        />
        <Textarea label="Комментарий" maxLength={500} {...form.field("comment")} />
      </Form>
    </Card>
  );
}
