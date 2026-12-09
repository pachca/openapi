import { Link, useNavigate, useParams } from "@tanstack/react-router";
import type { Id } from "@pachca/app-sdk";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Card, confirm, Empty, Facts, IconButton, Loading, Page, Person, Badge, toast } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { day, money, STATUSES, TONES } from "../../shared/items";

export function CardScreen() {
  const id = Number(useParams({ from: "/items/$id" }).id) as Id<"items">;
  const item = useQuery(api.items.get, { id });
  const remove = useMutation(api.items.remove);
  const navigate = useNavigate();

  if (item === undefined) return <Loading />;
  if (item === null) return <Empty title="Записи нет" action={<Button render={<Link to="/items" />}>К списку</Button>} />;

  const openFile = async () => pachca.download(await pachca.query(api.items.fileUrl, { id }));
  const drop = async () => {
    const yes = await confirm({ title: "Удаление записи", text: "Она пропадёт у всех. Действие нельзя отменить.", confirm: "Удалить", danger: true });
    if (!yes) return;
    await remove({ id });
    await navigate({ to: "/items" });
    toast("Запись удалена", { tone: "success" });
  };

  return (
    <Page width="narrow">
      <Button variant="ghost" icon="arrow-left" render={<Link to="/items" />}>К списку</Button>
      <Card title={item.title} actions={item.canEdit && <IconButton icon="trash-2" label="Удалить" tone="danger" onClick={drop} />}>
        <Facts
          items={[
            { label: "Статус", value: <Badge tone={TONES[item.status]}>{STATUSES[item.status]}</Badge> },
            { label: "Сумма", value: money(item.sum) },
            { label: "Срок", value: item.dueOn && day(item.dueOn) },
            { label: "Кто завёл", value: <Person name={item.ownerName} /> },
            { label: "Файл", value: item.file && <Button variant="link" onClick={openFile}>{item.fileName}</Button> },
          ]}
        />
      </Card>
    </Page>
  );
}
