import { useState } from "react";
import { AvatarGroup, Badge, Board, BoardCard, toast } from "@pachca/app-react/ui";

const REQUESTS = [
  { id: 1, title: "Монитор 27 дюймов", status: "new", kind: "Техника", owner: "Анна Орлова", sum: 32900 },
  { id: 2, title: "Доступ к аналитике", status: "new", kind: "Доступы", owner: "Марат Галеев", sum: 0 },
  { id: 3, title: "Ноутбуки для продаж", status: "doing", kind: "Техника", owner: "Дарья Титова", sum: 412000 },
  { id: 4, title: "Пропуск в новый офис", status: "doing", kind: "Доступы", owner: "Игорь Смирнов", sum: 0 },
  { id: 5, title: "Кресла для переговорной", status: "done", kind: "Мебель", owner: "Анна Орлова", sum: 86400 },
  { id: 6, title: "Продление лицензий", status: "done", kind: "Программы", owner: "Марат Галеев", sum: 150000 },
];

/**
 * Доска по этапам: колонка это статус записи. Карточку переносят мышью, а на телефоне пунктом её меню: `Board` рисует его
 * сам. В приложении `onMove` вызывает функцию, которая меняет статус, и возвращает её промис: при отказе карточка вернётся
 * на место сама. Нажатие открывает запись в панели `Sheet`.
 */
export function StageBoard() {
  const [cards, setCards] = useState(REQUESTS);
  return (
    <Board
      ariaLabel="Заявки"
      items={cards}
      columns={[
        { id: "new", title: "Новые", tone: "yellow" },
        { id: "doing", title: "В работе", tone: "blue" },
        { id: "done", title: "Готово", tone: "green" },
      ]}
      columnOf={(card) => card.status}
      itemKey={(card) => card.id}
      onMove={(card, to) => setCards(cards.map((one) => (one.id === card.id ? { ...one, status: to } : one)))}
      onOpen={(card) => toast(`Открыли: ${card.title}`)}
      card={(card) => (
        <BoardCard
          badge={<Badge>{card.kind}</Badge>}
          title={card.title}
          meta={card.sum ? `${card.sum.toLocaleString("ru-RU")} ₽` : undefined}
          end={<AvatarGroup people={[{ name: card.owner }]} />}
        />
      )}
    />
  );
}
