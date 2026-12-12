import { useState } from "react";
import {
  Attachment,
  Bubble,
  Gallery,
  Lightbox,
  List,
  ListItem,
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
    <MessageScroller label="Переписка" height={400}>
      <Message name="Дарья Титова" presence="online" time="10:42">Монитор заказали, привезут в четверг</Message>
      <Message time="10:43">
        Счёт и договор во вложениях
        <Attachment name="Счёт № 142.pdf" size="96 КБ" onOpen={() => toast("Открыли файл")} />
        <Attachment name="Договор поставки.docx" size="2,4 МБ" onOpen={() => toast("Открыли файл")} />
      </Message>
      <Message name="Ассистент" bot icon="bot" time="10:44">Заявку № 142 отметил как оплаченную</Message>
      <Message name="Игорь Смирнов" time="10:45" status="failed" onRetry={() => toast("Отправили ещё раз")} onDelete={() => toast("Удалили")}>
        Это не ушло: нажмите на треугольник
      </Message>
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
      <Marker>Вчера</Marker>
      {Array.from({ length: count }, (_, index) => (
        <Message key={index} name={index % 2 ? "Игорь Смирнов" : "Дарья Титова"} time={`17:${10 + index}`}>
          Заявка № {140 + index}
        </Message>
      ))}
      <Marker>Сегодня</Marker>
      <Message name="Дарья Титова" time="10:42">Все заявки за вчера согласованы</Message>
      <Message time="10:43">Счета передала в бухгалтерию</Message>
    </MessageScroller>
  );
}

export function GalleryExample() {
  return (
    <Message name="Дарья Титова" time="10:42">
      Фото нового офиса
      <Gallery
        label="Фото нового офиса"
        images={[
          { src: "/office.jpg", alt: "Рабочие места", width: 640, height: 360 },
          { src: "/plan.jpg", alt: "План этажа", width: 360, height: 540 },
          { src: "/team.jpg", alt: "Команда", width: 480, height: 480 },
        ]}
      />
    </Message>
  );
}

export function LightboxExample() {
  const [opened, setOpened] = useState<number | null>(null);
  const files = [
    { src: "/plan.jpg", name: "План этажа.jpg" },
    { src: "/rules.md", name: "Правила офиса.md" },
    { src: "/rooms.csv", name: "Переговорные.csv" },
  ];
  return (
    <>
      <List>
        {files.map((file, index) => (
          <ListItem key={file.src} title={file.name} onClick={() => setOpened(index)} />
        ))}
      </List>
      {opened !== null && <Lightbox files={files} defaultIndex={opened} onClose={() => setOpened(null)} />}
    </>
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
