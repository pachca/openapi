import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAction, useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, AvatarGroup, Button, Card, confirm, Empty, FormDialog, Input, List, ListItem, Menu, Page, PeopleMultiSelect, Row, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { useTeam, type Team } from "../useTeam";
import type { Member } from "./ShiftForm";

/** Сотрудники пространства для выбора в составе команды: один запрос на экран. */
function useColleagues(on: boolean) {
  const load = useAction(api.teams.colleagues);
  const [colleagues, setColleagues] = useState<Member[]>();
  useEffect(() => {
    if (on) load({}).match(setColleagues, () => setColleagues([]));
  }, [load, on]);
  return colleagues;
}

/**
 * Настройки графика: отдельный экран координатора, а не панель, ведь это настройки приложения, а не запись графика. Команды одной
 * карточкой: строка на команду с именами участников, в «…» правка названия и состава и удаление.
 */
export function SettingsScreen() {
  const { teams, coordinator } = useTeam();
  const colleagues = useColleagues(coordinator);
  const [editing, setEditing] = useState<{ team?: Team; members: Member[] }>();
  return (
    <Page width="narrow" title="Настройки" back={<Link to="/schedule" />}>
      {coordinator ? (
        <Card
          title="Команды"
          description="Кто в какой команде дежурит"
          actions={
            <Button icon="plus" onClick={() => setEditing({ members: [] })}>
              Новая команда
            </Button>
          }
        >
          <List ariaLabel="Команды" empty="Команд пока нет">
            {teams.map((team) => (
              <TeamRow key={team._id} team={team} onEdit={(members) => setEditing({ team, members })} />
            ))}
          </List>
        </Card>
      ) : (
        <Empty icon="lock" title="Настройки ведут координаторы" description="Команды и их состав меняет координатор графика." />
      )}
      {editing && <TeamForm {...editing} colleagues={colleagues} onClose={() => setEditing(undefined)} />}
    </Page>
  );
}

/** Строка команды: название и кто в ней, справа аватары участников и «…» с правкой и удалением. */
function TeamRow({ team, onEdit }: { team: Team; onEdit: (members: Member[]) => void }) {
  const membersResult = useQuery(api.teams.members, { team: team._id });
  const remove = useMutation(api.teams.remove);
  if (membersResult && membersResult.isErr()) return <ErrorScreen error={membersResult.error} />;
  const members = membersResult?.value;
  const drop = async () => {
    const text = `Команда «${team.name}» пропадёт вместе с прошедшими дежурствами и историей замен. Действие нельзя отменить.`;
    if (await confirm({ title: "Удаление команды", text, confirm: "Удалить", danger: true })) return remove({ id: team._id });
  };
  return (
    <ListItem
      title={team.name}
      description={members && (members.length ? members.map((m) => m.name).join(", ") : "В команде пока никого нет")}
      end={
        // Аватары справа, перед «…»: слева группы разной ширины сдвигали бы названия команд
        <Row gap={12} wrap={false}>
          {members && members.length > 0 && <AvatarGroup people={members.map((m) => ({ name: m.name, src: m.src }))} max={4} size={28} />}
          <Menu
            label={`Действия с командой «${team.name}»`}
            items={[
              { label: "Редактировать", icon: "edit", disabled: !members, onSelect: () => onEdit(members!) },
              "divider",
              { label: "Удалить", icon: "trash", danger: true, onSelect: drop },
            ]}
          />
        </Row>
      }
    />
  );
}

/**
 * Окно команды: название и состав одной формой с одной кнопкой. Без `team` заводит новую. Сотрудника с дежурствами впереди
 * сервер из команды не уберёт: отказ окно покажет над кнопкой.
 */
function TeamForm({ team, members, colleagues, onClose }: { team?: Team; members: Member[]; colleagues: Member[] | undefined; onClose: () => void }) {
  const create = useMutation(api.teams.create);
  const rename = useMutation(api.teams.rename);
  const add = useAction(api.teams.addMember);
  const remove = useMutation(api.teams.removeMember);
  const form = useForm({ name: team?.name ?? "", people: members.map((m) => m.id) });
  // Нынешние участники тоже в списке, даже если их нет среди найденных коллег
  const options = colleagues && [...members, ...colleagues.filter((c) => !members.some((m) => m.id === c.id))];

  const save = async () => {
    let id = team?._id;
    if (id === undefined) {
      const added = await create({ name: form.values.name });
      if (added.isErr()) return added;
      id = added.value;
    } else if (form.values.name !== team?.name) {
      const renamed = await rename({ id, name: form.values.name });
      if (renamed.isErr()) return renamed;
    }
    const was = members.map((m) => m.id);
    for (const userId of form.values.people.filter((x) => !was.includes(x))) {
      const added = await add({ team: id, userId });
      if (added.isErr()) return added;
    }
    for (const userId of was.filter((x) => !form.values.people.includes(x))) {
      const removed = await remove({ team: id, userId });
      if (removed.isErr()) return removed;
    }
  };

  return (
    <FormDialog title={team ? "Изменить команду" : "Новая команда"} submit={team ? "Сохранить" : "Создать"} disabled={!form.changed} onSubmit={save} onClose={onClose}>
      <Input label="Название" required maxLength={40} placeholder="Поддержка" {...form.field("name")} />
      <PeopleMultiSelect label="Состав" value={form.values.people} onChange={(people) => form.set({ people })} options={options} />
    </FormDialog>
  );
}

/** Первая команда с пустого экрана: то же окно. `onClose` получает новую команду, чтобы экран сразу её показал. */
export function NewTeam({ onClose }: { onClose: (id?: Id<"teams">) => void }) {
  const create = useMutation(api.teams.create);
  const form = useForm({ name: "" });
  const created = useRef<Id<"teams">>(undefined);
  return (
    <FormDialog
      title="Новая команда"
      submit="Создать"
      onSubmit={async () => {
        const response = await create({ name: form.values.name });
        if (response.isErr()) return response;
        created.current = response.value;
      }}
      onClose={() => onClose(created.current)}
    >
      <Input label="Название" hideLabel required maxLength={40} placeholder="Поддержка" {...form.field("name")} />
    </FormDialog>
  );
}
