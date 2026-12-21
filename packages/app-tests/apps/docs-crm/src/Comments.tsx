import { Fragment } from "react";
import { Loading, Markdown, Message, MessageDivider, MessageInput, Stack } from "@pachca/app-react/ui";

/** Комментарий, как его отдаёт `comments.list`: текст, когда написан и кто автор. */
export type Comment = { _id: string | number; _creationTime: number; text: string; authorName: string; authorPhoto?: string };

const clock = (time: number) => new Date(time).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

/** Плашка дня над комментариями этого дня: «Сегодня», «Вчера», «18 декабря». */
function day(time: number): string {
  const date = new Date(time).toDateString();
  if (date === new Date().toDateString()) return "Сегодня";
  if (date === new Date(Date.now() - 86_400_000).toDateString()) return "Вчера";
  return new Date(time).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

/**
 * Обсуждение записи в её панели: комментарии старые сверху, плашка над каждым днём, у подряд идущих комментариев одного
 * автора за день имя и аватар только у первого. Внизу поле ответа с аватаром того, кто пишет.
 */
export function Comments({
  data,
  placeholder,
  maxLength,
  onSend,
}: {
  /** Ответ `comments.list`: комментарии. Пока `undefined`, видна загрузка */
  data: { comments: readonly Comment[] } | undefined;
  /** «Комментарий к заявке» */
  placeholder: string;
  maxLength: number;
  onSend: (text: string) => unknown;
}) {
  if (!data) return <Loading />;
  return (
    <Stack gap={4}>
      {data.comments.map((c, i) => {
        const before = data.comments[i - 1];
        const newDay = !before || day(before._creationTime) !== day(c._creationTime);
        const same = !newDay && before.authorName === c.authorName;
        return (
          <Fragment key={c._id}>
            {newDay && <MessageDivider>{day(c._creationTime)}</MessageDivider>}
            <Message name={same ? undefined : c.authorName} src={c.authorPhoto} time={clock(c._creationTime)}>
              <Markdown text={c.text} />
            </Message>
          </Fragment>
        );
      })}
      <MessageInput compact placeholder={placeholder} maxLength={maxLength} onSend={onSend} />
    </Stack>
  );
}
