import type { WhiteboardItem, WhiteboardTemplate, WhiteboardTone } from "@pachca/app-react/ui";

// Шаблоны собраны из тех же элементов, что кладут на доску руками: области, пустые стикеры, надписи, фигуры, линии и таблицы.
// Ключи нужны только внутри шаблона, чтобы линии знали свои фигуры: доска выдаёт копиям новые.
let last = 0;
const key = (): string => `tpl${String(++last).padStart(5, "0")}`;

const NOTE = 200;
const GAP = 16;
const PAD = 24;
/** Место под вопрос области над её стикерами */
const HEAD = 52;

const text = (x: number, y: number, value: string, size: "s" | "m" | "l" = "m", w = 480): WhiteboardItem => ({ id: key(), type: "text", x, y, w, text: value, size });

/** Область с вопросом и пустыми стикерами своего цвета. */
function zone(x: number, y: number, title: string, tone: WhiteboardTone, question: string, notes: number, perRow = 2, rows = Math.max(2, Math.ceil(notes / perRow))): WhiteboardItem[] {
  const w = PAD * 2 + perRow * NOTE + (perRow - 1) * GAP;
  // В узкой области, шириной в один стикер, вопрос занимает две строки
  const head = perRow === 1 ? HEAD + 20 : HEAD;
  const h = head + PAD + rows * NOTE + (rows - 1) * GAP;
  // В серой области серые стикеры сливаются с ней, поэтому там лежат обычные жёлтые
  const paper: WhiteboardTone = tone === "gray" ? "yellow" : tone;
  return [
    { id: key(), type: "section", x, y, w, h, text: title, tone },
    text(x + PAD, y + 18, question, "s", w - PAD * 2),
    ...Array.from({ length: notes }, (_, i): WhiteboardItem => ({ id: key(), type: "note", x: x + PAD + (i % perRow) * (NOTE + GAP), y: y + head + Math.floor(i / perRow) * (NOTE + GAP), w: NOTE, h: NOTE, z: i + 1, text: "", tone: paper })),
  ];
}

/** Области в ряд. */
function row(zones: readonly (readonly [title: string, tone: WhiteboardTone, question: string])[], notes: number, perRow = 2, rows?: number): WhiteboardItem[] {
  const step = PAD * 2 + perRow * NOTE + (perRow - 1) * GAP + 32;
  return zones.flatMap(([title, tone, question], i) => zone(i * step, 0, title, tone, question, notes, perRow, rows));
}

const shape = (x: number, y: number, value: string, kind: WhiteboardItem["shape"], tone: WhiteboardTone = "gray", w = 180, h = 80): WhiteboardItem => ({ id: key(), type: "shape", x, y, w, h, z: 1, text: value, shape: kind, tone });
const link = (from: WhiteboardItem, to: WhiteboardItem, label?: string, arrow: WhiteboardItem["arrow"] = "end", route?: WhiteboardItem["route"]): WhiteboardItem => ({
  id: key(),
  type: "line",
  x: from.x,
  y: from.y,
  x2: to.x,
  y2: to.y,
  from: from.id,
  to: to.id,
  arrow,
  ...(label ? { text: label } : {}),
  ...(route ? { route } : {}),
});
/** Стрелка схемы: ломаная под прямым углом. Когда фигуры раздвигают, она остаётся ровной */
const step = (from: WhiteboardItem, to: WhiteboardItem, label?: string): WhiteboardItem => link(from, to, label, "end", "elbow");

/** Таблица с шапкой и пустыми строками: ячейки лежат в тексте, строки через перевод строки, ячейки через табуляцию. */
function table(x: number, y: number, head: readonly string[], rows: number, tone: WhiteboardTone, col = 180): WhiteboardItem {
  const empty = head.map(() => "").join("\t");
  return { id: key(), type: "table", x, y, w: head.length * col, h: (rows + 1) * 44, z: 1, tone, text: [head.join("\t"), ...Array.from({ length: rows }, () => empty)].join("\n") };
}

function compare(): WhiteboardItem[] {
  return [
    text(0, 0, "Что выбираем", "l", 900),
    text(0, 48, "Вариант на строку. Заполните таблицу вместе, а решение запишите на стикер", "s", 900),
    table(0, 96, ["Вариант", "Плюсы", "Минусы", "Цена", "Срок"], 4, "blue"),
    { id: key(), type: "note", x: 932, y: 96, w: NOTE, h: NOTE, z: 2, text: "", tone: "green" },
    text(932, 304, "Решение и почему", "s", NOTE),
  ];
}

function duties(): WhiteboardItem[] {
  return [text(0, 0, "Кто за что отвечает", "l", 800), text(0, 48, "Задача на строку: у каждой один ответственный и срок", "s", 800), table(0, 96, ["Задача", "Отвечает", "Срок", "Готово"], 6, "green", 200)];
}

function brainstorm(): WhiteboardItem[] {
  const ideas = zone(0, 0, "Идеи", "yellow", "Одна идея на стикер. Пишите всё, что приходит в голову: обсуждать будем потом", 8, 4);
  // Стикеры разных цветов: на общей доске так видно, где чья стопка
  const tones: WhiteboardTone[] = ["yellow", "blue", "green", "red"];
  ideas.filter((item) => item.type === "note").forEach((item, i) => (item.tone = tones[i % tones.length]));
  return [...ideas, ...zone(PAD * 2 + 4 * NOTE + 3 * GAP + 32, 0, "Берём в работу", "green", "Отметьте лучшие идеи штампами и перенесите сюда те, что собрали больше всего", 0, 2, 2)];
}

function matrix(): WhiteboardItem[] {
  const [w, h] = [PAD * 2 + 2 * NOTE + GAP, HEAD + PAD + NOTE];
  const cell = (col: number, line: number, title: string, tone: WhiteboardTone, question: string) => zone(96 + col * (w + 24), line * (h + 48), title, tone, question, 1, 2, 1);
  const [right, bottom] = [96 + 2 * w + 24, 2 * h + 48];
  return [
    ...cell(0, 0, "Сделать сейчас", "green", "Пользы много, сил мало"),
    ...cell(1, 0, "Запланировать", "blue", "Пользы много, но и сил много"),
    ...cell(0, 1, "Если будет время", "yellow", "Быстро, но пользы немного"),
    ...cell(1, 1, "Не делать", "gray", "Сил много, пользы мало"),
    { id: key(), type: "line", x: 48, y: bottom, x2: 48, y2: 0, arrow: "end" },
    { id: key(), type: "line", x: 96, y: bottom + 40, x2: right, y2: bottom + 40, arrow: "end" },
    text(-28, bottom / 2 - 12, "Польза", "m", 72),
    text(96 + w - 28, bottom + 52, "Усилия", "m", 100),
  ];
}

function flowchart(): WhiteboardItem[] {
  const start = shape(0, 0, "Начало", "round", "green");
  const first = shape(0, 140, "Шаг", "rect");
  const check = shape(-10, 280, "Условие?", "diamond", "yellow", 200, 130);
  const yes = shape(0, 470, "Шаг", "rect");
  const no = shape(300, 305, "Другой шаг", "rect");
  const done = shape(0, 610, "Конец", "round", "red");
  const stop = shape(300, 470, "Конец", "round", "red");
  return [start, first, check, yes, no, done, stop, step(start, first), step(first, check), step(check, yes, "да"), step(check, no, "нет"), step(yes, done), step(no, stop)];
}

function swot(): WhiteboardItem[] {
  const [w, h] = [PAD * 2 + 2 * NOTE + GAP, HEAD + PAD + NOTE];
  const cell = (col: number, line: number, title: string, tone: WhiteboardTone, question: string) => zone(col * (w + 32), line * (h + 32), title, tone, question, 2, 2, 1);
  return [
    ...cell(0, 0, "Сильные стороны", "green", "В чём мы лучше других"),
    ...cell(1, 0, "Слабые стороны", "red", "Чего нам не хватает"),
    ...cell(0, 1, "Возможности", "blue", "Что вокруг играет нам на руку"),
    ...cell(1, 1, "Угрозы", "orange", "Что может помешать"),
  ];
}

function decision(): WhiteboardItem[] {
  const columns = row(
    [
      ["За", "green", "Что говорит в пользу решения"],
      ["Против", "red", "Что говорит против и чем мы рискуем"],
    ],
    4
  );
  const width = PAD * 2 + 2 * NOTE + GAP;
  return [text(0, -64, "Какое решение обсуждаем?", "l", 2 * width + 32), ...columns, ...zone(2 * (width + 32), 0, "Итог", "blue", "Что решили и кто делает первый шаг", 1, 2, 2)];
}

function journey(): WhiteboardItem[] {
  const stages = ["Узнаёт о нас", "Выбирает", "Покупает", "Пользуется", "Советует другим"];
  // В каждом шаге три стикера, сверху вниз: что человек делает, что думает и что ему мешает
  const lines: readonly (readonly [string, WhiteboardTone])[] = [
    ["Что делает", "yellow"],
    ["Что думает", "blue"],
    ["Что мешает", "red"],
  ];
  const columns = stages.flatMap((stage, i) => {
    const items = zone(i * (PAD * 2 + NOTE + 32), 0, stage, "gray", "Шаг пути клиента", 3, 1, 3);
    items.filter((item) => item.type === "note").forEach((item, at) => (item.tone = lines[at]![1]));
    return items;
  });
  return [...columns, ...lines.map(([label], i) => text(-150, HEAD + 20 + i * (NOTE + GAP) + 88, label, "m", 130))];
}

function whys(): WhiteboardItem[] {
  const shapes = [
    shape(0, 0, "Что случилось", "rect", "red", 360, 72),
    ...Array.from({ length: 5 }, (_, i) => shape(0, (i + 1) * 120, "Почему?", "rect", "gray", 360, 72)),
    shape(0, 6 * 120, "Настоящая причина", "round", "green", 360, 72),
  ];
  return [...shapes, ...shapes.slice(1).map((next, i) => link(shapes[i]!, next))];
}

function orgchart(): WhiteboardItem[] {
  const head = shape(360, 0, "Руководитель", "rect", "purple", 200, 64);
  const teams = [0, 360, 720].flatMap((x, i) => {
    const team = shape(x, 150, "Отдел", "rect", (["blue", "green", "orange"] as const)[i], 200, 64);
    const people = [x - 60, x + 110].map((at) => shape(at, 300, "Сотрудник", "round", "gray", 150, 52));
    return [team, ...people, link(head, team, undefined, "none", "elbow"), ...people.map((person) => link(team, person, undefined, "none", "elbow"))];
  });
  return [head, ...teams];
}

function roadmap(): WhiteboardItem[] {
  const tones: WhiteboardTone[] = ["green", "blue", "purple", "orange"];
  const stride = NOTE + 80;
  return [
    { id: key(), type: "line", x: -40, y: 28, x2: 4 * stride, y2: 28, arrow: "end" },
    ...tones.flatMap((tone, i): WhiteboardItem[] => [
      shape(i * stride + 20, 0, `Этап ${i + 1}`, "round", tone, 160, 56),
      text(i * stride + 20, -44, "Срок", "s", 160),
      { id: key(), type: "note", x: i * stride, y: 96, w: NOTE, h: NOTE, z: 1, text: "", tone },
      { id: key(), type: "note", x: i * stride, y: 96 + NOTE + GAP, w: NOTE, h: NOTE, z: 2, text: "", tone },
    ]),
  ];
}

function mindmap(): WhiteboardItem[] {
  const center = shape(0, 0, "Тема", "ellipse", "purple", 200, 110);
  const tones: WhiteboardTone[] = ["blue", "green", "orange", "red"];
  const places: readonly (readonly [number, number])[] = [
    [-330, -150],
    [370, -150],
    [-330, 180],
    [370, 180],
  ];
  return [
    center,
    ...places.flatMap(([x, y], i) => {
      const branch = shape(x, y, "Ветка", "round", tones[i], 160, 56);
      const side = x < 0 ? -1 : 1;
      const leaves = [-1, 1].map((n) => shape(x + side * 220, y + n * 50, "Мысль", "round", "gray", 140, 44));
      return [branch, ...leaves, link(center, branch, undefined, "none"), ...leaves.map((leaf) => link(branch, leaf, undefined, "none"))];
    }),
  ];
}

export const TEMPLATES: readonly WhiteboardTemplate[] = [
  { name: "Мозговой штурм", description: "Собрать идеи на стикерах и выбрать лучшие штампами", items: brainstorm() },
  {
    name: "Ретроспектива",
    description: "Что получилось, что мешало и что делаем дальше",
    items: row(
      [
        ["Что получилось", "green", "Чем мы довольны и что стоит повторить"],
        ["Что мешало", "red", "Что тормозило работу и отнимало силы"],
        ["Идеи", "blue", "Что попробовать по-другому"],
        ["Что делаем", "yellow", "Кто и что берёт на себя до следующей встречи"],
      ],
      2,
      1,
      3
    ),
  },
  {
    name: "Начать, перестать, продолжить",
    description: "Три колонки для обратной связи о любой работе",
    items: row(
      [
        ["Начать", "blue", "Чего нам не хватает"],
        ["Перестать", "red", "Что не приносит пользы"],
        ["Продолжить", "green", "Что работает хорошо"],
      ],
      4
    ),
  },
  { name: "Польза и усилия", description: "Разложить идеи по четырём клеткам и понять, с чего начать", items: matrix() },
  {
    name: "Канбан",
    description: "Задачи на стикерах едут слева направо",
    items: row(
      [
        ["Запланировано", "gray", "Что собираемся сделать"],
        ["В работе", "blue", "Что делаем сейчас"],
        ["Готово", "green", "Что уже сделали"],
      ],
      3,
      1,
      4
    ),
  },
  {
    name: "Планёрка",
    description: "Что сделали, что делаем и что мешает",
    items: row(
      [
        ["Вчера", "gray", "Что успели"],
        ["Сегодня", "blue", "Чем заняты"],
        ["Мешает", "red", "Где нужна помощь"],
      ],
      4
    ),
  },
  { name: "Блок-схема", description: "Шаги, условие и стрелки между ними", items: flowchart() },
  { name: "Карта мыслей", description: "Тема в середине и ветки вокруг неё", items: mindmap() },
  { name: "Сильные и слабые стороны", description: "Четыре клетки: сильные и слабые стороны, возможности и угрозы", items: swot() },
  { name: "За и против", description: "Взвесить решение и записать итог", items: decision() },
  { name: "Путь клиента", description: "Шаги клиента: что он делает, что думает и что ему мешает", items: journey() },
  { name: "Пять почему", description: "Дойти от сбоя до его настоящей причины", items: whys() },
  { name: "Структура команды", description: "Кто кому подчиняется: руководитель, отделы, сотрудники", items: orgchart() },
  { name: "План по этапам", description: "Этапы на оси времени и задачи под каждым", items: roadmap() },
  { name: "Сравнение вариантов", description: "Таблица с плюсами, минусами, ценой и сроком и стикер для решения", items: compare() },
  { name: "Кто за что отвечает", description: "Таблица задач с ответственным и сроком", items: duties() },
];
