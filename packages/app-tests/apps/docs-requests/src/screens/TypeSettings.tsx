import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Card, Empty, Input, Loading, Page, PeopleMultiSelect, RadioGroup, SettingsRow, Switch, Segments, confirm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { LIMITS, MODES, MODE_HINTS } from "../../shared/requests";
import { emojiOptions } from "./Settings";

/** Текст сохраняет кнопка: по букве настройку не шлют. Переключатели и списки сохраняются сразу. */
function TextRow({ title, description, value, maxLength, placeholder, required, onSave }: { title: string; description?: string; value: string; maxLength: number; placeholder?: string; required?: boolean; onSave: (value: string) => unknown }) {
  const [text, setText] = useState(value);
  return (
    <SettingsRow title={title} description={description} below>
      <Input label={title} value={text} onChange={setText} maxLength={maxLength} placeholder={placeholder} />
      <Button disabled={text.trim() === value || (required && !text.trim())} onClick={() => onSave(text)}>
        Сохранить
      </Button>
    </SettingsRow>
  );
}

/** Настройки одного типа заявки: что спросить у сотрудника и кто согласует. */
export function TypeSettingsScreen() {
  const { id } = useParams({ strict: false });
  const me = useQuery(api.people.me);
  const types = useQuery(api.types.list, me?.isAdmin ? { manage: true } : "skip");
  const people = useQuery(api.people.list);
  const update = useMutation(api.types.update);
  const setApprovers = useMutation(api.types.setApprovers);
  const remove = useMutation(api.types.remove);
  const navigate = useNavigate();

  if (me?.isAdmin === false) return <Empty icon="lock" title="Настройки меняет администратор пространства" />;
  if (types === undefined) return <Loading />;
  const type = types.find((t) => String(t.id) === id);
  if (!type) return <Empty icon="clipboard-list" title="Такого типа заявки нет" actions={<Button render={<Link to="/settings" />}>К настройкам</Button>} />;

  const ask = async () => {
    const yes = await confirm({ title: "Удаление типа", text: `Тип «${type.title}» пропадёт у сотрудников. Уже поданные заявки останутся и дойдут до решения.`, confirm: "Удалить", danger: true });
    if (!yes) return;
    await navigate({ to: "/settings" });
    await remove({ id: type.id });
  };

  return (
    <Page width="narrow">
      <Card title={`${type.emoji} ${type.title}`} back={<Link to="/settings" />}>
        {/* key: после сохранения строка берёт новое значение за исходное, и кнопка снова неактивна */}
        <TextRow key={`title:${type.title}`} title="Название" value={type.title} maxLength={LIMITS.title} required onSave={(title) => update({ id: type.id, title })} />
        <SettingsRow title="Значок">
          <Segments variant="chips" label="Значок" value={type.emoji} onChange={(emoji) => update({ id: type.id, emoji })} options={emojiOptions} />
        </SettingsRow>
        <TextRow
          key={`hint:${type.hint ?? ""}`}
          title="Пояснение"
          description="Строка под названием в списке типов: когда подавать и что указать"
          value={type.hint ?? ""}
          maxLength={LIMITS.hint}
          placeholder="Ежегодный и за свой счёт"
          onSave={(hint) => update({ id: type.id, hint })}
        />
      </Card>
      <Card title="Что спросить в заявке" description="Комментарий сотрудник может написать всегда. Без дат и суммы он обязателен">
        <SettingsRow title="Даты" description="С какого по какой день: отпуск, командировка, удалённая работа">
          <Switch label="Даты" checked={type.dates} onChange={(dates) => update({ id: type.id, dates })} />
        </SettingsRow>
        <SettingsRow title="Сумма" description="Сколько нужно денег, в рублях: закупка, компенсация, бюджет поездки">
          <Switch label="Сумма" checked={type.sum} onChange={(sum) => update({ id: type.id, sum })} />
        </SettingsRow>
      </Card>
      <Card title="Кто согласует" description="Поданные заявки идут по маршруту, который был на день подачи">
        <SettingsRow title="Согласующие" description="Сотрудник их не выбирает. Свою заявку согласующий не решает: она уйдёт остальным" below>
          <PeopleMultiSelect
            label="Согласующие"
            placeholder="Выберите сотрудников"
            value={type.approvers.map((a) => a.id)}
            options={people}
            onChange={(userIds) => setApprovers({ id: type.id, userIds })}
          />
        </SettingsRow>
        {type.approvers.length > 1 && (
          <SettingsRow title="Порядок" description="Как заявка идёт по согласующим">
            <RadioGroup
              label="Порядок"
              value={type.mode}
              onChange={(mode) => update({ id: type.id, mode })}
              options={Object.entries(MODES).map(([value, label]) => ({ value, label, description: MODE_HINTS[value] }))}
            />
          </SettingsRow>
        )}
      </Card>
      <Card
        footer={
          <Button variant="ghost" icon="trash" danger onClick={ask}>
            Удалить тип
          </Button>
        }
      >
        <SettingsRow title="Показывать сотрудникам" description="Скрытый тип нельзя выбрать в новой заявке. Поданные заявки остаются">
          <Switch label="Показывать сотрудникам" checked={!type.hidden} onChange={(shown) => update({ id: type.id, hidden: !shown })} />
        </SettingsRow>
      </Card>
    </Page>
  );
}
