import { ErrorScreen } from "@pachca/app-react/ui";
import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  Badge,
  Banner,
  Button,
  Divider,
  EmojiIcon,
  Facts,
  FormDialog,
  Heading,
  Loading,
  Menu,
  PeopleSelect,
  Person,
  Select,
  Sheet,
  Steps,
  Textarea,
  confirm,
  toast,
  useForm,
} from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { LIMITS, MODES, MODE_HINTS, STATUSES, period, rubles } from "../shared/requests";
import { STEP_STATES, STEP_WORDS, TONES, day, moment } from "./looks";
import { useNewRequest } from "./NewRequest";

type Request = NonNullable<(typeof api.requests.get)["_return"]>;

/** Отказ без причины не уходит: автор должен понять, что поправить. */
export function RejectDialog({ request, onClose }: { request: Id<"requests">; onClose: () => void }) {
  const decide = useMutation(api.approvals.decide);
  const form = useForm({ comment: "" });
  return (
    <FormDialog
      title="Отклонить заявку"
      submit="Отклонить"
      danger
      onClose={onClose}
      onSubmit={async () => {
        const decideResult = await decide({ request, approve: false, comment: form.values.comment });
        if (decideResult.isErr()) return decideResult;
        onClose();
      }}
    >
      <Textarea label="Причина" required autoFocus maxLength={LIMITS.comment} hint="Её увидит автор заявки" {...form.field("comment")} />
    </FormDialog>
  );
}

/** Согласующий в отпуске или ушёл: администратор ставит на его место другого. */
function ReplaceDialog({ request, onClose }: { request: Request; onClose: () => void }) {
  const peopleResult = useQuery(api.people.list);
  const replace = useMutation(api.approvals.replace);
  const open = request.steps.filter((s) => s.state === "waiting" || s.state === "queued");
  const form = useForm({ step: String(open[0]?.id ?? ""), userId: "" });
  if (peopleResult && peopleResult.isErr()) return <ErrorScreen error={peopleResult.error} />;
  const people = peopleResult?.value;
  const busy = new Set(request.steps.filter((s) => s.state !== "replaced").map((s) => s.userId));

  return (
    <FormDialog
      title="Заменить согласующего"
      submit="Заменить"
      onClose={onClose}
      onSubmit={async () => {
        const replaceResult = await replace({ id: Number(form.values.step) as Id<"approvals">, userId: form.values.userId });
        if (replaceResult.isErr()) return replaceResult;
        onClose();
      }}
    >
      {open.length > 1 && <Select label="Кого" required options={open.map((s) => ({ value: String(s.id), label: s.name }))} {...form.field("step")} />}
      <PeopleSelect
        label={open.length > 1 ? "На кого" : `Вместо сотрудника ${open[0]?.name ?? ""}`}
        required
        hint="Бот напишет новому согласующему, у прежнего кнопки пропадут"
        options={people?.filter((p) => p.id !== request.author && !busy.has(p.id))}
        {...form.field("userId")}
      />
    </FormDialog>
  );
}

/** Панель заявки: что просят, кто просит и как идёт согласование. Кнопки зависят от того, кто смотрит. */
export function RequestSheet({ id, onClose }: { id: Id<"requests">; onClose: () => void }) {
  const requestResult = useQuery(api.requests.get, { id });
  const decide = useMutation(api.approvals.decide);
  const cancel = useMutation(api.requests.cancel);
  const resend = useMutation(api.approvals.resend);
  const start = useNewRequest();
  const [rejecting, setRejecting] = useState(false);
  const [replacing, setReplacing] = useState(false);

  if (requestResult && requestResult.isErr()) return <ErrorScreen error={requestResult.error} />;
  const request = requestResult?.value;
  if (request === undefined) {
    return (
      <Sheet title="Заявка" onClose={onClose}>
        <Loading />
      </Sheet>
    );
  }

  const pending = request.status === "pending";
  const revoke = async () => {
    const yes = await confirm({ title: "Отзыв заявки", text: "Согласующим больше не нужно будет решать. Подать заявку заново можно в любой момент.", confirm: "Отозвать", danger: true });
    if (yes) return cancel({ id });
  };
  const again = () => {
    onClose();
    start({ type: request.type, custom: request.custom, title: request.title, text: request.text, startsOn: request.startsOn, endsOn: request.endsOn, sum: request.sum });
  };

  // Кнопки стоят под названием заявки: первой то, ради чего её открыл тот, кто смотрит, остальное в меню рядом
  const approve = async () => {
    const decideResult = await decide({ request: id, approve: true });
    if (decideResult.isErr()) return decideResult;
    toast("Заявка согласована", { tone: "success" });
  };
  const replace = { label: "Заменить согласующего", icon: "user-plus" as const, onSelect: () => setReplacing(true) };
  // Тип могли удалить или скрыть: тогда прежнюю заявку заново не подать, только новую
  const reusable = request.isAuthor && !pending && request.status !== "approved" && (request.type !== undefined || request.custom);
  const main = request.canDecide ? (
    <>
      <Button variant="primary" icon="check" onClick={approve}>
        Согласовать
      </Button>
      <Button icon="x" onClick={() => setRejecting(true)}>
        Отклонить
      </Button>
    </>
  ) : request.isAuthor && pending ? (
    <Button icon="undo-2" onClick={revoke}>
      Отозвать заявку
    </Button>
  ) : reusable ? (
    <Button icon="refresh-cw" onClick={again}>
      Подать заново
    </Button>
  ) : request.canReplace ? (
    <Button icon={replace.icon} onClick={replace.onSelect}>
      {replace.label}
    </Button>
  ) : null;
  // Администратору, который сам решает или сам подал заявку, замена согласующего уходит в меню
  const more = request.canReplace && (request.canDecide || request.isAuthor);

  return (
    <Sheet
      title="Заявка"
      start={<EmojiIcon emoji={request.emoji} />}
      heading={request.title}
      actions={
        main && (
          <>
            {main}
            {more && <Menu label="Действия с заявкой" items={[replace]} />}
          </>
        )
      }
      onClose={onClose}
    >
      <Facts
        items={[
          { label: "Статус", hideLabel: true, value: <Badge tone={TONES[request.status]} size="md">{STATUSES[request.status]}</Badge> },
          ...(request.startsOn && request.endsOn ? [{ label: "Даты", icon: "calendar" as const, value: period(request.startsOn, request.endsOn) }] : []),
          ...(request.sum !== undefined ? [{ label: "Сумма", icon: "banknote" as const, value: rubles(request.sum) }] : []),
        ]}
      />
      <Divider />
      <Facts
        items={[
          { label: "Автор", value: <Person name={request.authorName} src={request.authorPhoto} /> },
          { label: "Подана", value: day(request.created) },
          ...(request.text ? [{ label: request.startsOn || request.sum !== undefined ? "Комментарий" : "Что нужно", value: request.text }] : []),
        ]}
      />
      <Divider />
      {request.isAuthor && request.undelivered && (
        <Banner
          tone="yellow"
          title="Бот не смог написать согласующему"
          actions={
            <Button onClick={() => resend({ request: id })}>
              Отправить ещё раз
            </Button>
          }
        >
          Заявка всё равно ждёт в отборе «На моём согласовании»
        </Banner>
      )}
      <Heading info={request.steps.length > 1 ? `${MODES[request.mode]}. ${MODE_HINTS[request.mode]}` : "Решает один согласующий: после его ответа заявка сразу согласована или отклонена"}>
        Согласование
      </Heading>
      <Steps
        ariaLabel="Ход согласования"
        items={request.steps.map((s) => ({
          title: s.title ?? "Согласующий",
          state: STEP_STATES[s.state] ?? "waiting",
          stateLabel: STEP_WORDS[s.state],
          person: { name: s.name, src: s.photo },
          date: s.decidedAt ? moment(s.decidedAt) : undefined,
          note: s.comment ?? (s.undelivered ? "Бот не смог написать" : undefined),
        }))}
      />
      {rejecting && <RejectDialog request={id} onClose={() => setRejecting(false)} />}
      {replacing && <ReplaceDialog request={request} onClose={() => setReplacing(false)} />}
    </Sheet>
  );
}
