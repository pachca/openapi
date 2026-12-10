import { useState } from "react";
import {
  Attachment,
  Bubble,
  Marker,
  Message,
  MessageScroller,
  Questionnaire,
  Row,
  Stack,
  toast,
  Trace,
} from "@pachca/app-react/ui";

export function MessageExample() {
  return (
    <MessageScroller label="Переписка" height={220}>
      <Message name="Дарья Титова" time="10:42">Монитор заказали, привезут в четверг</Message>
      <Message>Второе сообщение подряд: имени и аватара нет</Message>
      <Message name="Игорь Смирнов" status="failed" onRetry={() => toast("Отправили ещё раз")}>Это не ушло</Message>
    </MessageScroller>
  );
}

export function BubbleExample() {
  return (
    <Stack gap={8}>
      <Bubble>Чужое сообщение</Bubble>
      <Bubble tone="own">Своё сообщение</Bubble>
    </Stack>
  );
}

export function MarkerExample() {
  return (
    <Stack gap={12}>
      <Marker>Сегодня</Marker>
      <Marker tone="primary">Новые сообщения</Marker>
    </Stack>
  );
}

export function AttachmentExample() {
  return (
    <Row gap={8}>
      <Attachment name="Договор поставки.pdf" size="2,4 МБ" onOpen={() => toast("Открыли файл")} onRemove={() => toast("Убрали")} />
      <Attachment name="Смета.xlsx" size="180 КБ" onOpen={() => toast("Открыли файл")} onRemove={() => toast("Убрали")} />
    </Row>
  );
}

export function MessageScrollerExample() {
  const [count, setCount] = useState(5);
  return (
    <MessageScroller label="Переписка с ассистентом" height={260} onReachTop={() => setCount(count + 5)}>
      <Marker>Сегодня</Marker>
      {Array.from({ length: count }, (_, index) => (
        <Message key={index} name={index % 2 ? "Игорь Смирнов" : "Дарья Титова"} time={`10:${40 + index}`}>
          Заявка № {140 + index}
        </Message>
      ))}
    </MessageScroller>
  );
}

export function TraceExample() {
  return (
    <Trace
      steps={[
        { title: "Искал заявки за неделю", detail: "найдено 14", state: "done" },
        { title: "Считаю итоги по отделам", state: "running" },
      ]}
    />
  );
}

export function QuestionnaireExample() {
  const [answers, setAnswers] = useState<Record<string, readonly string[]>>({});
  return (
    <Questionnaire
      questions={[
        { id: "period", title: "За какой период собрать отчёт?", options: { week: "Неделя", month: "Месяц" } },
        { id: "dept", title: "Какие отделы включить?", options: { sales: "Продажи", buy: "Закупки" }, multiple: true },
      ]}
      answers={answers}
      onAnswersChange={setAnswers}
      onSubmit={() => toast("Ответы отправлены", { tone: "success" })}
    />
  );
}
