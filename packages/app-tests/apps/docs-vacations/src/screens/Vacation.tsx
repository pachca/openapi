import { useMutation } from "@pachca/app-react";
import { Button, confirm, Dialog, Text } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn } from "../../shared/dates";
import { periodName } from "../text";

type Props = { vacation: { _id: Id<"vacations">; ownerName: string; from: string; to: string }; own: boolean; onClose: () => void };

export function Vacation({ vacation: { _id: id, ownerName, from, to }, own, onClose }: Props) {
  const remove = useMutation(api.vacations.remove);

  // Удалённого отпуска в списке нет, его окно закроется само
  const drop = async () => {
    const text = `Отпуск ${periodName(from, to)} пропадёт из календаря. Действие нельзя отменить.`;
    if (await confirm({ title: "Удаление отпуска", text, confirm: "Удалить", danger: true })) await remove({ id });
  };

  return (
    <Dialog
      title={ownerName}
      onClose={onClose}
      actions={
        own && (
          <Button variant="danger" onClick={drop}>
            Удалить отпуск
          </Button>
        )
      }
    >
      <Text>
        {periodName(from, to)}, дней: {daysIn(from, to)}
      </Text>
    </Dialog>
  );
}
