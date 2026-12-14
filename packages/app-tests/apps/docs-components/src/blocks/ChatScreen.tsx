import { useState } from "react";
import { Attachment, CodeBlock, Form, Gallery, Markdown, MessageDivider, Message, MessageList, Row, Textarea, toast } from "@pachca/app-react/ui";

type Sent = { id: number; text: string; time: string };
const now = () => new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

/**
 * Экран-переписка: лента занимает всё место под шапкой (`height="fill"`), поле ответа стоит под ней. Сообщения идут
 * вплотную, без своих отступов. У следующего подряд сообщения того же автора `name` не передают, и оно встаёт под
 * первым без аватара и имени. Плашки дат и граница новых сообщений лежат прямо в ленте. Более ранние сообщения
 * подгружает `onReachTop`.
 */
export function ChatScreen() {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<Sent[]>([]);
  return (
    <>
      <MessageList ariaLabel="Переписка отдела закупок" height="fill">
        <MessageDivider>Вчера</MessageDivider>
        <Message name="Дарья Титова" time="17:02">
          <Markdown text={"Заявки за неделю:\n- монитор 27 дюймов\n- кресло для переговорной"} />
        </Message>
        <Message time="17:03">
          <Row gap={8} wrap>
            <Attachment name="Счёт № 142.pdf" size="96 КБ" onOpen={() => toast("Открыли файл")} />
            <Attachment name="Смета на мебель.xlsx" size="180 КБ" onOpen={() => toast("Открыли файл")} />
          </Row>
        </Message>
        <Message name="Ассистент" bot icon="bot" time="17:10">
          Собрал выгрузку для бухгалтерии:
          <CodeBlock code={"SELECT title, amount\nFROM requests\nWHERE status = 'approved'\nORDER BY amount DESC;"} />
        </Message>
        <MessageDivider tone="primary">Новые сообщения</MessageDivider>
        <MessageDivider>Сегодня</MessageDivider>
        <Message name="Игорь Смирнов" time="10:40">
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
        <Message time="10:41">Переезжаем в понедельник</Message>
        {sent.map((message, index) => (
          <Message key={message.id} name={index === 0 ? "Вы" : undefined} time={message.time}>
            {message.text}
          </Message>
        ))}
      </MessageList>
      <Form
        submit="Отправить"
        disabled={!text.trim()}
        onSubmit={() => {
          setSent((list) => [...list, { id: list.length + 1, text: text.trim(), time: now() }]);
          setText("");
        }}
      >
        <Textarea label="Сообщение" hideLabel placeholder="Напишите сообщение" rows={1} autosize value={text} onChange={setText} />
      </Form>
    </>
  );
}
