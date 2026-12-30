import { useJob, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Button, List, ListItem, Row, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Invoices() {
  const invoicesResult = useQuery(api.invoices.list);
  if (invoicesResult && invoicesResult.isErr()) return <ErrorScreen error={invoicesResult.error} />;
  const invoices = invoicesResult?.value;
  return (
    <List ariaLabel="Счета" empty="Счетов нет">
      {invoices?.map((i) => (
        <ListItem key={i._id} title={i.company} end={<Pay invoice={i._id} />} />
      ))}
    </List>
  );
}

export function Pay({ invoice }: { invoice: Id<"invoices"> }) {
  const pay = useJob(api.invoices.pay, { key: `pay:${invoice}` }); // у каждой строки свой запуск
  return (
    <Row>
      {pay.state === "success" && <Text tone="muted">Оплачено</Text>}
      {pay.error && <Text tone="red">{pay.error.message}</Text>}
      <Button busy={pay.isRunning} onClick={() => pay.start({ invoice })}>
        Оплатить
      </Button>
    </Row>
  );
}
