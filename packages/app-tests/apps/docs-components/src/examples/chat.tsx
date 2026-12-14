import { useState } from "react";
import {
  Attachment,
  Bubble,
  Gallery,
  Lightbox,
  List,
  ListItem,
  MessageDivider,
  Message,
  MessageList,
  Questionnaire,
  Row,
  Stack,
  toast,
  ActivityLog,
  MessageInput,
  IconButton,
  Avatar,
  Card,
} from "@pachca/app-react/ui";

export function MessageExample() {
  return (
    <MessageList ariaLabel="Переписка" height={400}>
      <Message name="Дарья Титова" presence="online" time="10:42">Монитор заказали, привезут в четверг</Message>
      <Message time="10:43">
        Счёт и договор во вложениях
        <Attachment name="Счёт № 142.pdf" size="96 КБ" onOpen={() => toast("Открыли файл")} />
        <Attachment name="Договор поставки.docx" size="2,4 МБ" onOpen={() => toast("Открыли файл")} />
      </Message>
      <Message name="Ассистент" bot icon="bot" time="10:44">Заявку № 142 отметил как оплаченную</Message>
      <Message name="Игорь Смирнов" time="10:45" state="failed" onRetry={() => toast("Отправили ещё раз")} onDelete={() => toast("Удалили")}>
        Это не ушло: нажмите на треугольник
      </Message>
    </MessageList>
  );
}

export function BubbleExample() {
  return (
    <Stack gap={8}>
      <Bubble>Чужое сообщение</Bubble>
      <Bubble variant="own">Своё сообщение</Bubble>
    </Stack>
  );
}

export function MessageDividerExample() {
  return (
    <Stack gap={12}>
      <MessageDivider>Сегодня</MessageDivider>
      <MessageDivider tone="primary">Новые сообщения</MessageDivider>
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

export function MessageListExample() {
  const [count, setCount] = useState(5);
  return (
    <MessageList ariaLabel="Переписка с ассистентом" height={260} onReachTop={() => setCount(count + 5)}>
      <MessageDivider>Вчера</MessageDivider>
      {Array.from({ length: count }, (_, index) => (
        <Message key={index} name={index % 2 ? "Игорь Смирнов" : "Дарья Титова"} time={`17:${10 + index}`}>
          Заявка № {140 + index}
        </Message>
      ))}
      <MessageDivider>Сегодня</MessageDivider>
      <Message name="Дарья Титова" time="10:42">Все заявки за вчера согласованы</Message>
      <Message time="10:43">Счета передала в бухгалтерию</Message>
    </MessageList>
  );
}

/** Комментарии к задаче: сообщения в карточке, под ними поле ответа. Пустое поле это одна строка рядом с аватаром автора. */
export function MessageInputExample() {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <Card title="Комментарии">
      <Stack gap={4}>
        <Message name="Игорь Смирнов" time="10:40">
          Макет экрана настроек готов, посмотрите до пятницы
        </Message>
        <Message name="Дарья Титова" time="10:42">
          Посмотрела: в узком окне кнопка уезжает под текст
        </Message>
        {sent.map((text, index) => (
          <Message key={index} name="Анна Орлова" time="10:44">
            {text}
          </Message>
        ))}
        <MessageInput
          compact
          placeholder="Комментарий к задаче"
          start={<Avatar name="Анна Орлова" size={36} decorative />}
          actions={
            <>
              <IconButton icon="paperclip" label="Прикрепить файл" onClick={() => toast("Открыли выбор файла")} />
              <IconButton icon="at-sign" label="Упомянуть" onClick={() => toast("Открыли список сотрудников")} />
            </>
          }
          onSend={(text) => setSent((list) => [...list, text])}
        />
      </Stack>
    </Card>
  );
}

export function GalleryExample() {
  return (
    <Message name="Дарья Титова" time="10:42">
      Фото нового офиса
      <Gallery
        ariaLabel="Фото нового офиса"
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

export function ActivityLogExample() {
  return (
    <ActivityLog
      items={[
        { title: "Искал заявки за неделю", note: "найдено 14", state: "done" },
        { title: "Считаю итоги по отделам", state: "current" },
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
