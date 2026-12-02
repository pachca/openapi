import { useState } from "react";
import { useAction, useMutation, useQuery } from "@pachca/app-react";
import { Avatar, Button, Card, Input, List, ListItem, Loading, PeopleSelect, Row, SettingsRow, Switch, Text } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { period } from "../../shared/dates";
import { KINDS } from "../../shared/kinds";

type Found = { userId: string; name: string; title: string };

export function SettingsScreen() {
  const approvers = useQuery(api.approvers.list);
  const digest = useQuery(api.digest.status);
  const waiting = useQuery(api.requests.waiting);
  const search = useAction(api.approvers.search);
  const add = useAction(api.approvers.add);
  const remove = useMutation(api.approvers.remove);
  const reassign = useMutation(api.requests.reassign);
  const toggle = useMutation(api.digest.toggle);
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found[]>([]);

  if (approvers === undefined || digest === undefined || waiting === undefined) return <Loading />;

  return (
    <>
      <Card title="Кто согласует">
        <List label="Согласующие">
          {approvers.map((a) => (
            <ListItem
              key={a._id}
              start={<Avatar name={a.name} decorative />}
              title={a.name}
              end={
                <Button size="sm" onClick={() => remove({ id: a._id })}>
                  Убрать
                </Button>
              }
            />
          ))}
        </List>
        {/* Enter в поле нажимает «Найти» */}
        <form onSubmit={(e) => e.preventDefault()}>
          <Row>
            <Input label="Найти сотрудника" hideLabel placeholder="Имя, фамилия или отдел" value={text} onChange={setText} />
            <Button type="submit" disabled={!text.trim()} onClick={async () => setFound(await search({ text }))}>
              Найти
            </Button>
          </Row>
        </form>
        <List label="Найденные сотрудники">
          {found.map((u) => (
            <ListItem
              key={u.userId}
              start={<Avatar name={u.name} decorative />}
              title={u.name}
              description={u.title}
              end={
                <Button variant="primary" size="sm" onClick={() => add({ userId: u.userId })}>
                  Добавить
                </Button>
              }
            />
          ))}
        </List>
      </Card>
      <Card title="Ждут решения">
        {waiting.length === 0 && <Text tone="muted">Заявок нет</Text>}
        {waiting.map((r) => (
          <SettingsRow key={r._id} title={r.authorName ?? "Сотрудник"} description={`${KINDS[r.kind]}, ${period(r.startsOn, r.endsOn)}`}>
            <PeopleSelect
              label="Кто согласует"
              required
              placeholder="Выберите согласующего"
              style={{ width: 240 }}
              value={approvers.some((a) => a.userId === r.approver) ? r.approver : ""}
              options={approvers.filter((a) => a.userId !== r.author).map((a) => ({ id: a.userId, name: a.name }))}
              onChange={(approver) => reassign({ id: r._id, approver })}
            />
          </SettingsRow>
        ))}
      </Card>
      <Card>
        <SettingsRow title="Утренняя сводка" description="По будням в 10:00 бот напоминает согласующим о заявках без решения">
          <Switch label="Утренняя сводка" checked={digest.on} onChange={(on) => toggle({ on })} />
        </SettingsRow>
      </Card>
    </>
  );
}
