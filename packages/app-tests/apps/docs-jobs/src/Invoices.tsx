import { useState } from "react";
import { useJobStatus, useMutation, useQuery } from "@pachca/app-react";
import type { Id, JobId } from "@pachca/app-sdk";
import { Button, List, ListItem, Row, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Invoices() {
  const invoices = useQuery(api.invoices.list);
  return (
    <List ariaLabel="Счета" empty="Счетов нет">
      {invoices?.map((i) => (
        <ListItem key={i._id} title={i.company} end={<Pay invoice={i._id} />} />
      ))}
    </List>
  );
}

export function Pay({ invoice }: { invoice: Id<"invoices"> }) {
  const pay = useMutation(api.invoices.pay);
  const [job, setJob] = useState<JobId>();
  const status = useJobStatus(job);
  // Отказ мутации, например не администратору, кнопка покажет уведомлением
  return (
    <Row>
      {status.state === "success" && <Text tone="muted">Оплачено</Text>}
      {status.error && <Text tone="red">{status.error.message}</Text>}
      <Button size="sm" busy={status.isRunning} onClick={async () => setJob(await pay({ invoice }))}>
        Оплатить
      </Button>
    </Row>
  );
}
