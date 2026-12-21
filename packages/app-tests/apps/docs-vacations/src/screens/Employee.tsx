import { Avatar, Badge, Button, Facts, Heading, Icon, List, ListItem, Sheet, Tag, today } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { daysIn } from "../../shared/dates";
import { kindOf } from "../../shared/kinds";
import { tagColor } from "../tagColor";
import { daysName, periodName } from "../../shared/text";

type Entry = { _id: Id<"vacations">; from: string; to: string; kind?: string; comment?: string; state?: string };

type Props = {
  person: { id: string; name: string; src?: string; tags: string[] };
  /** Все записи сотрудника по порядку первых дней, `undefined` пока загружаются */
  entries: Entry[] | undefined;
  own: boolean;
  onOpen: (id: Id<"vacations">) => void;
  onClose: () => void;
};

export function Employee({ person, entries, own, onOpen, onClose }: Props) {
  const now = today();
  const current = entries?.filter((x) => x.to >= now);
  // Прошедшие сверху свежие
  const past = entries?.filter((x) => x.to < now).reverse();

  // Дни, которые уже прошли в этом году: идущее отсутствие по сегодня, начатое в прошлом году с 1 января
  const first = `${now.slice(0, 4)}-01-01`;
  const spent = new Map<string, number>();
  // Ждущие и отклонённые отпуска ещё не отгуляны
  for (const entry of entries?.filter((x) => !x.state) ?? []) {
    const from = entry.from > first ? entry.from : first;
    const to = entry.to < now ? entry.to : now;
    if (from > to) continue;
    const kind = kindOf(entry.kind).name;
    spent.set(kind, (spent.get(kind) ?? 0) + daysIn(from, to));
  }
  const total = [...spent.values()].reduce((sum, days) => sum + days, 0);
  const parts = [...spent].map(([name, days]) => `${name.toLowerCase()} ${days}`).join(", ");

  const row = (entry: Entry) => {
    const kind = kindOf(entry.kind);
    // Год пишем, когда он не нынешний
    const year = entry.from.slice(0, 4) === now.slice(0, 4) ? "" : ` ${entry.from.slice(0, 4)}`;
    return (
      <ListItem
        key={entry._id}
        start={<Icon name={kind.icon} />}
        title={periodName(entry.from, entry.to) + year}
        badge={
          entry.state === "pending" ? (
            <Badge tone="yellow" icon="clock">
              Ждёт согласования
            </Badge>
          ) : entry.state === "rejected" ? (
            <Badge tone="red">Отклонён</Badge>
          ) : (
            entry.from <= now && now <= entry.to && <Badge tone="green">Сейчас</Badge>
          )
        }
        description={entry.comment ? `${kind.name} · ${entry.comment}` : kind.name}
        meta={daysName(daysIn(entry.from, entry.to))}
        onClick={() => onOpen(entry._id)}
      />
    );
  };

  return (
    <Sheet
      title="Сотрудник"
      heading={person.name}
      headingDescription={person.tags.length > 0 ? person.tags.map((tag) => <Tag key={tag} color={tagColor(tag)}>{tag}</Tag>) : undefined}
      media={<Avatar name={person.name} src={person.src} decorative />}
      actions={
        // Откроется профиль сотрудника в Пачке, из него пишут в личные сообщения
        !own && (
          <Button icon="message-circle" href={`https://app.pachca.com/chats?user_id=${person.id}`}>
            Написать
          </Button>
        )
      }
      onClose={onClose}
    >
      <Heading>Сейчас и впереди</Heading>
      <List ariaLabel="Сейчас и впереди" empty="Отсутствий не записано">
        {current?.map(row)}
      </List>
      <Heading>Завершённые</Heading>
      <List ariaLabel="Завершённые" empty="Прошедших пока нет">
        {past?.map(row)}
      </List>
      {entries && <Facts items={[{ label: `За ${now.slice(0, 4)} год`, value: spent.size > 1 ? `${daysName(total)}: ${parts}` : daysName(total) }]} />}
    </Sheet>
  );
}
