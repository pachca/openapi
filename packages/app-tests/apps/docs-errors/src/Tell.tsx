import { useState } from "react";
import { useJobStatus, useMutation, type JobId } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function Tell({ id }: { id: Id<"bookings"> }) {
  const send = useMutation(api.announce.send);
  const [job, setJob] = useState<JobId>();
  const [refused, setRefused] = useState("");
  const status = useJobStatus(job);
  const error = refused || status.error?.message;

  const submit = async () => {
    setRefused("");
    try {
      setJob(await send({ id }));
    } catch (e) {
      setRefused(errorText(e));
    }
  };

  return (
    <div>
      <button disabled={status.isRunning} onClick={submit}>
        Прислать мне бронь
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
