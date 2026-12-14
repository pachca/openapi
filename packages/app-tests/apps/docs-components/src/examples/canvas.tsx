import { useState } from "react";
import {
  applyWhiteboardChanges,
  BarList,
  copyWhiteboardItems,
  Grid,
  Stack,
  Text,
  Whiteboard,
  WhiteboardPreview,
  WhiteboardTemplateInput,
  whiteboardVotes,
  type WhiteboardChange,
  type WhiteboardItem,
  type WhiteboardTemplate,
  type WhiteboardTone,
} from "@pachca/app-react/ui";

// Имена придуманы
const PEOPLE = ["Анна Орлова", "Марат Галеев", "Дарья Титова"].map((name) => ({ name }));
const ME = PEOPLE[0]!;

const NOTE = 200;
const GAP = 16;
const PAD = 24;
const HEAD = 60;
const TONES: WhiteboardTone[] = ["yellow", "blue", "green"];
const IDEAS = ["Одна форма на технику и доступы", "Показывать срок в сообщении бота", "Разбор заявок по пятницам"];

const notes = IDEAS.map(
  (text, i): WhiteboardItem => ({ id: `note-${i}`, type: "note", x: PAD + i * (NOTE + GAP), y: HEAD, w: NOTE, h: NOTE, z: i + 1, text, tone: TONES[i], author: PEOPLE[i]! })
);
// Штамп на стикере считается голосом
const votes = (note: number, emojis: string[]): WhiteboardItem[] =>
  emojis.map((emoji, i) => ({ id: `stamp-${note}-${i}`, type: "stamp", x: notes[note]!.x + NOTE - 26 - i * 26, y: notes[note]!.y - 15, z: 100 + i, emoji, author: PEOPLE[(i + 1) % PEOPLE.length]! }));

const FLOW = 3 * NOTE + 2 * GAP + PAD * 2 + 80;

/** Область со стикерами и голосами и рядом схема из фигур со стрелками. */
const ITEMS: WhiteboardItem[] = [
  { id: "zone", type: "section", x: 0, y: 0, w: 3 * NOTE + 2 * GAP + PAD * 2, h: HEAD + NOTE + PAD, text: "Что улучшить в заявках", tone: "gray" },
  ...notes,
  ...votes(0, ["👍", "👍", "🔥"]),
  ...votes(1, ["👍"]),
  { id: "step-1", type: "shape", x: FLOW, y: 0, w: 200, h: 72, z: 1, text: "Заявка", shape: "round", tone: "blue" },
  { id: "step-2", type: "shape", x: FLOW, y: 140, w: 200, h: 120, z: 2, text: "Дороже 50\u00a0000\u00a0₽?", shape: "diamond", tone: "yellow" },
  { id: "step-3", type: "shape", x: FLOW + 280, y: 152, w: 200, h: 96, z: 3, text: "Закупка", shape: "ellipse", tone: "purple" },
  { id: "line-1", type: "line", x: FLOW, y: 0, x2: FLOW, y2: 140, from: "step-1", to: "step-2", arrow: "end" },
  { id: "line-2", type: "line", x: FLOW, y: 140, x2: FLOW + 280, y2: 152, from: "step-2", to: "step-3", arrow: "end", text: "нет" },
];

const zone = (x: number, title: string, tone: WhiteboardTone): WhiteboardItem[] => [
  { id: `zone-${x}`, type: "section", x, y: 0, w: 2 * NOTE + GAP + PAD * 2, h: HEAD + NOTE + PAD, text: title, tone },
  ...Array.from({ length: 2 }, (_, i): WhiteboardItem => ({ id: `blank-${x}-${i}`, type: "note", x: x + PAD + i * (NOTE + GAP), y: HEAD, w: NOTE, h: NOTE, z: i + 1, text: "", tone })),
];

const TEMPLATES: WhiteboardTemplate[] = [
  { name: "Плюсы и минусы", description: "Две области с пустыми стикерами", items: [...zone(0, "Плюсы", "green"), ...zone(2 * NOTE + GAP + PAD * 2 + 32, "Минусы", "red")] },
  { name: "Три шага", description: "Фигуры со стрелками", items: ITEMS.filter((item) => item.id.startsWith("step-") || item.id.startsWith("line-")) },
];

export function WhiteboardExample() {
  const [items, setItems] = useState(ITEMS);
  // Автора новому элементу ставит приложение: у настоящего это делает функция на сервере
  const change = (changes: WhiteboardChange[]) =>
    setItems((all) => applyWhiteboardChanges(all, changes.map((one) => (one.type === "add" ? { ...one, item: { ...one.item, author: ME } } : one))));
  return <Whiteboard ariaLabel="Что улучшить в заявках" items={items} onChange={change} me={ME} templates={TEMPLATES} people={PEOPLE} />;
}

export function WhiteboardPreviewExample() {
  return (
    <Grid min={260}>
      <WhiteboardPreview items={ITEMS} ariaLabel="Доска «Что улучшить в заявках»" />
      {/* Итоги голосования: штампы на стикерах посчитаны по стикерам */}
      <BarList
        ariaLabel="Стикеры по числу голосов"
        items={whiteboardVotes(ITEMS)
          .filter((row) => row.votes > 0)
          .map((row) => ({ label: row.text, value: row.votes }))}
      />
    </Grid>
  );
}

export function WhiteboardTemplateInputExample() {
  const [template, setTemplate] = useState<string | null>(null);
  // Новая доска получает копии элементов шаблона: у копий свои ключи
  const items = copyWhiteboardItems(TEMPLATES.find((one) => one.name === template)?.items ?? []);
  return (
    <Stack gap={12}>
      <WhiteboardTemplateInput label="С чего начать" templates={TEMPLATES} value={template} onChange={setTemplate} />
      <Text tone="muted" size="sm">
        {template ? `Новая доска получит элементов из шаблона: ${items.length}` : "Пустая доска: элементов нет"}
      </Text>
    </Stack>
  );
}
