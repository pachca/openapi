import { useState } from "react";
import { useJobStatus, useMutation, useQuery } from "@pachca/app-react";
import type { Id, JobId } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function Invoices() {
  const invoices = useQuery(api.invoices.list);
  return (
    <ul>
      {invoices?.map((i) => (
        <li key={i._id}>
          {i.company} <Pay invoice={i._id} />
        </li>
      ))}
    </ul>
  );
}

export function Pay({ invoice }: { invoice: Id<"invoices"> }) {
  const pay = useMutation(api.invoices.pay);
  const [job, setJob] = useState<JobId>();
  const [refused, setRefused] = useState("");
  const status = useJobStatus(job);
  const start = async () => {
    setRefused("");
    try {
      setJob(await pay({ invoice }));
    } catch (e) {
      setRefused(errorText(e));
    }
  };
  return (
    <>
      <button disabled={status.isRunning} onClick={start}>
        Оплатить
      </button>
      {status.state === "success" && "Оплачено"}
      {refused || status.error?.message}
    </>
  );
}
