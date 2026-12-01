import { useState } from "react";
import { useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { daysIn } from "../../shared/dates";
import { errorText } from "../errors";
import { periodName } from "../text";
import { Dialog } from "../ui/Dialog";

type Props = { vacation: { _id: Id<"vacations">; ownerName: string; from: string; to: string }; own: boolean; onClose: () => void };

export function Vacation({ vacation, own, onClose }: Props) {
  const remove = useMutation(api.vacations.remove);
  const [error, setError] = useState("");

  // Удалённого отпуска в списке нет, его окно закроется само
  const drop = async () => {
    setError("");
    try {
      await remove({ id: vacation._id });
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Dialog title={vacation.ownerName} onClose={onClose}>
      {error && <p className="err">{error}</p>}
      <p>
        {periodName(vacation.from, vacation.to)}, дней: {daysIn(vacation.from, vacation.to)}
      </p>
      {own && (
        <div className="actions">
          <button className="btn danger" onClick={drop}>
            Удалить отпуск
          </button>
        </div>
      )}
    </Dialog>
  );
}
