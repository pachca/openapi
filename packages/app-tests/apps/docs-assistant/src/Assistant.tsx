import { useMutation, useQuery } from "@pachca/app-react";
import { Badge, Banner, Bubble, Button, Empty, Loading, Markdown, Message, MessageInput, MessageList, Row, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

type Answer = NonNullable<ReturnType<typeof useQuery<typeof api.assistant.mine>>>[number];
type Draft = Answer["drafts"][number];

const DECIDED: Record<string, { label: string; tone: "gray" | "blue" | "green" | "yellow" }> = {
  declined: { label: "Отклонено", tone: "gray" },
  approved: { label: "Отправляется", tone: "blue" },
  sending: { label: "Отправляется", tone: "blue" },
  sent: { label: "Отправлено", tone: "green" },
  unknown: { label: "Неизвестно, дошло ли", tone: "yellow" },
};

/** Почему ответ не закончен. Текст и черновики, которые успели прийти, остаются на экране. */
function reason({ end, stop, code }: Answer): string {
  if (code === "access_changed") return "Доступ к приложению изменился, поэтому ответ прервался";
  if (code === "consent_required") return "Вы отозвали доступ приложения, поэтому ответ прервался";
  if (end === "limit") return "Модель не закончила ответ";
  if (end === "stopped" || stop || code === "stopped") return "Ответ остановлен";
  if (end === "failed") return "Сервис модели не ответил до конца";
  return code === "interrupted" ? "Ответ прервался" : "Ответить не получилось";
}

export function Assistant() {
  const answers = useQuery(api.assistant.mine);
  const ask = useMutation(api.assistant.ask);

  if (!answers) return <Loading />;
  return (
    <>
      {answers.length ? (
        <MessageList ariaLabel="Переписка с помощником" height="fill">
          {answers.map((answer) => (
            <Reply key={answer._id} answer={answer} />
          ))}
        </MessageList>
      ) : (
        <Empty icon="bot" title="Спросите о своих заявках" description="Помощник найдёт нужные заявки и подготовит сообщения исполнителям. Отправляете их вы." />
      )}
      <MessageInput placeholder="Вопрос о заявках" maxLength={2000} onSend={(question) => ask({ question })} />
    </>
  );
}

function Reply({ answer }: { answer: Answer }) {
  const again = useMutation(api.assistant.again);
  const stop = useMutation(api.assistant.stop);
  const working = !answer.end && (answer.state === "pending" || answer.state === "running");
  const progress = answer.state === "pending" ? "Ждёт очереди" : "Отвечает";

  return (
    <>
      <Message name="Вы">{answer.question}</Message>
      <Message name="Помощник" bot icon="bot">
        {answer.text && <Markdown text={answer.text} />}
        {answer.end === "done" && !answer.text && <Text tone="muted">Модель ничего не ответила. Спросите иначе.</Text>}
        {answer.drafts.map((draft) => (
          <Letter key={draft._id} draft={draft} />
        ))}
        {answer.problem && (
          <Text tone="muted" size="sm">
            Ошибка инструмента {answer.problem}
          </Text>
        )}
        {working && (
          <Row>
            <Text tone="muted">{answer.stop ? "Останавливается" : progress}</Text>
            {!answer.stop && (
              <Button size="sm" onClick={() => stop({ id: answer._id })}>
                Остановить
              </Button>
            )}
          </Row>
        )}
        {!working && answer.end !== "done" && (
          <Banner tone="yellow" actions={<Button onClick={() => again({ id: answer._id })}>Ответить заново</Button>}>
            {reason(answer)}
          </Banner>
        )}
      </Message>
    </>
  );
}

/** Сообщение, которое подготовила модель: сотрудник видит, что и кому уйдёт, и решает, отправлять ли. */
function Letter({ draft }: { draft: Draft }) {
  const decide = useMutation(api.assistant.decide);
  const decided = DECIDED[draft.state];
  const answer = (approved: boolean) => decide({ id: draft._id, text: draft.text, assignee: draft.assignee, approved });

  return (
    <>
      <Text tone="muted" size="sm">
        Кому: {draft.assigneeName}, по заявке «{draft.title}»
      </Text>
      <Bubble>{draft.text}</Bubble>
      {draft.moved && <Text size="sm">Исполнитель заявки сменился, проверьте текст</Text>}
      {decided ? (
        <Badge tone={decided.tone}>{decided.label}</Badge>
      ) : (
        <Row>
          <Button size="sm" onClick={() => answer(true)}>
            Отправить исполнителю
          </Button>
          <Button size="sm" onClick={() => answer(false)}>
            Отклонить
          </Button>
          {draft.state === "failed" && <Text tone="red" size="sm">Сообщение не отправлено</Text>}
        </Row>
      )}
    </>
  );
}
