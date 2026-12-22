import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Button, Card, Form, Input, List, ListItem, Sheet, Text, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

type Item = NonNullable<ReturnType<typeof useQuery<typeof api.reports.mine>>>[number];

// Разбор помнит сделанный шаг, поэтому после обрыва его спокойно продолжают: свой текст вместо общего
const REASONS: Record<string, string> = {
  interrupted: "Разбор прервался",
  timeout: "Не успел за 10 минут",
};

export function Report() {
  const reports = useQuery(api.reports.mine);
  const start = useMutation(api.reports.start);
  const form = useForm({ contract: "" });

  const submit = async () => {
    await start({ contract: form.values.contract });
    form.reset();
  };

  return (
    <>
      <Card title="Разбор договора">
        <Form submit="Разобрать" onSubmit={submit}>
          <Input label="Номер договора" required {...form.field("contract")} />
        </Form>
      </Card>
      <List ariaLabel="Разборы" empty="Разборов нет">
        {reports?.map((r) => (
          <ReportItem key={r._id} report={r} />
        ))}
      </List>
    </>
  );
}

function ReportItem({ report }: { report: Item }) {
  const start = useMutation(api.reports.start);
  const stop = useMutation(api.reports.stop);
  const [open, setOpen] = useState(false);

  if (report.text) {
    return (
      <>
        <ListItem title={report.contract} description={report.text} onClick={() => setOpen(true)} />
        {open && (
          <Sheet title="Разбор договора" heading={report.contract} onClose={() => setOpen(false)}>
            <Text>{report.text}</Text>
          </Sheet>
        )}
      </>
    );
  }

  if (report.state === "pending" || report.state === "running") {
    const waiting = report.state === "pending" ? "Ждёт очереди" : "Разбирается";
    return (
      <ListItem
        title={report.contract}
        description={report.stop ? "Останавливается" : waiting}
        end={!report.stop && <Button onClick={() => stop({ id: report._id })}>Остановить</Button>}
      />
    );
  }

  // Остановлен сотрудником, прервался, не уложился в срок или сервис отказал
  const reason = report.code && (REASONS[report.code] ?? report.error);
  return (
    <ListItem
      title={report.contract}
      description={report.stop ? "Остановлен" : reason}
      end={<Button onClick={() => start({ contract: report.contract })}>Продолжить</Button>}
    />
  );
}
