import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Card, Empty, Form, Input, Loading, Page, PeopleMultiSelect, RadioGroup, SettingsRow, Switch, Segments, confirm, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { LIMITS, MODES, MODE_HINTS } from "../../shared/requests";
import { saved } from "../saved";
import { emojiOptions } from "./Settings";

/** Текст сохраняет одна кнопка на все поля: по букве настройку не шлют. Переключатели и списки ниже сохраняются сразу, и об этом говорит уведомление. */
function Naming({ type }: { type: { id: Id<"types">; title: string; emoji: string; hint?: string | null } }) {
  const update = useMutation(api.types.update);
  const form = useForm({ title: type.title, emoji: type.emoji, hint: type.hint ?? "" });
  return (
    <Card title="Название и пояснение" description="Так тип видит сотрудник, когда подаёт заявку">
      <Form submit="Сохранить" disabled={!form.changed} onSubmit={() => saved(update({ id: type.id, ...form.values }))}>
        <Input label="Название" required maxLength={LIMITS.title} {...form.field("title")} />
        <Segments variant="chips" label="Значок" options={emojiOptions} {...form.field("emoji")} />
        <Input label="Пояснение" hint="Строка под названием в списке типов: когда подавать и что указать" maxLength={LIMITS.hint} placeholder="Ежегодный и за свой счёт" {...form.field("hint")} />
      </Form>
    </Card>
  );
}

/** Настройки одного типа заявки: что спросить у сотрудника и кто согласует. */
export function TypeSettingsScreen() {
  const { id } = useParams({ strict: false });
  const meResult = useQuery(api.people.me);
  const me = meResult?.isOk() ? meResult.value : undefined;
  const typesResult = useQuery(api.types.list, me?.manager ? { manage: true } : "skip");
  const types = typesResult?.isOk() ? typesResult.value : undefined;
  const peopleResult = useQuery(api.people.list);
  const update = useMutation(api.types.update);
  const setApprovers = useMutation(api.types.setApprovers);
  const remove = useMutation(api.types.remove);
  const navigate = useNavigate();

  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  if (typesResult && typesResult.isErr()) return <ErrorScreen error={typesResult.error} />;
  if (peopleResult && peopleResult.isErr()) return <ErrorScreen error={peopleResult.error} />;
  const people = peopleResult?.value;
  if (me?.manager === false) return <Empty icon="lock" title="Настройки меняют те, кто ведёт заявки" />;
  if (types === undefined) return <Loading />;
  const type = types.find((t) => String(t.id) === id);
  if (!type) return <Empty icon="clipboard-list" title="Такого типа заявки нет" actions={<Button render={<Link to="/settings" />}>К настройкам</Button>} />;

  const ask = async () => {
    const yes = await confirm({ title: "Удаление типа", text: `Тип «${type.title}» пропадёт у сотрудников. Уже поданные заявки останутся и дойдут до решения.`, confirm: "Удалить", danger: true });
    if (!yes) return;
    await navigate({ to: "/settings" });
    return remove({ id: type.id });
  };

  return (
    // Экран одной записи: заголовок со стрелкой «Назад» встаёт в шапку приложения вместо вкладок
    <Page width="narrow" title={`${type.emoji} ${type.title}`} back={<Link to="/settings" />}>
      {/* key: после сохранения форма берёт новые значения за исходные, и кнопка снова неактивна */}
      <Naming key={`${type.title}|${type.emoji}|${type.hint ?? ""}`} type={type} />
      <Card title="Что спросить в заявке" description="Комментарий сотрудник может написать всегда. Без дат и суммы он обязателен">
        <SettingsRow title="Даты" description="С какого по какой день: отпуск, командировка, удалённая работа">
          <Switch label="Даты" checked={type.dates} onChange={(dates) => saved(update({ id: type.id, dates }))} />
        </SettingsRow>
        <SettingsRow title="Сумма" description="Сколько нужно денег, в рублях: закупка, компенсация, бюджет поездки">
          <Switch label="Сумма" checked={type.sum} onChange={(sum) => saved(update({ id: type.id, sum }))} />
        </SettingsRow>
      </Card>
      <Card title="Кто согласует" description="Поданные заявки идут по маршруту, который был на день подачи">
        <SettingsRow title="Согласующие" description="Сотрудник их не выбирает. Свою заявку согласующий не решает: она уйдёт остальным" below>
          <PeopleMultiSelect
            label="Согласующие"
            placeholder="Выберите сотрудников"
            value={type.approvers.map((a) => a.id)}
            options={people}
            onChange={(userIds) => saved(setApprovers({ id: type.id, userIds }))}
          />
        </SettingsRow>
        {type.approvers.length > 1 && (
          <SettingsRow title="Порядок" description="Как заявка идёт по согласующим">
            <RadioGroup
              label="Порядок"
              value={type.mode}
              onChange={(mode) => saved(update({ id: type.id, mode }))}
              options={Object.entries(MODES).map(([value, label]) => ({ value, label, description: MODE_HINTS[value] }))}
            />
          </SettingsRow>
        )}
      </Card>
      <Card
        footer={
          <Button icon="trash" danger onClick={ask}>
            Удалить тип
          </Button>
        }
      >
        <SettingsRow title="Показывать сотрудникам" description="Скрытый тип нельзя выбрать в новой заявке. Поданные заявки остаются">
          <Switch label="Показывать сотрудникам" checked={!type.hidden} onChange={(shown) => saved(update({ id: type.id, hidden: !shown }))} />
        </SettingsRow>
      </Card>
    </Page>
  );
}
