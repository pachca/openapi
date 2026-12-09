import { useMutation } from "@pachca/app-react";
import { Button, Dialog, Facts, Person, Select, Badge, confirm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { CATEGORIES, COLUMNS, FIRST_COLUMN } from "../../shared/board";
import { rubles } from "../money";

type Props = {
  request: { _id: Id<"requests">; _creationTime: number; title: string; sum: number; category: string; status: string; author: string; authorName: string };
  me: { id: string; isAdmin: boolean };
  onMove: (status: string) => Promise<unknown>;
  onClose: () => void;
};

export function Details({ request, me, onMove, onClose }: Props) {
  const remove = useMutation(api.requests.remove);
  const canRemove = me.isAdmin || (request.author === me.id && request.status === FIRST_COLUMN);
  const category = CATEGORIES[request.category];

  const ask = async () => {
    const yes = await confirm({ title: "Удаление заявки", text: `Заявка «${request.title}» пропадёт у всех. Действие нельзя отменить.`, confirm: "Удалить", danger: true });
    if (yes) await remove({ id: request._id });
  };

  return (
    <Dialog title={request.title} onClose={onClose} actions={canRemove && <Button variant="danger" onClick={ask}>Удалить заявку</Button>}>
      <Facts
        items={[
          { label: "Сумма", value: rubles(request.sum) },
          { label: "Категория", value: <Badge tone={category?.tone}>{category?.name ?? request.category}</Badge> },
          { label: "Кто просит", value: <Person name={request.authorName} /> },
          { label: "Подана", value: new Date(request._creationTime).toLocaleDateString("ru-RU") },
          ...(me.isAdmin ? [] : [{ label: "Статус", value: COLUMNS[request.status] }]),
        ]}
      />
      {me.isAdmin && <Select label="Статус" value={request.status} onChange={onMove} options={COLUMNS} />}
    </Dialog>
  );
}
