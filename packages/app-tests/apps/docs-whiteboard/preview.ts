import { definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { TEMPLATES } from "./src/templates";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя проверяет подпись на стикере. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Марат Галеев"],
  ["3", "Дарья Орлова"],
  ["4", "Игорь Леонов"],
  ["5", "Константин Александрович Преображенский-Оболенский"],
  ["6", "Олег Смирнов"],
]);
const name = (userId: string) => people.get(userId) ?? "Сотрудник";

const HOUR = 3_600_000;
const ago = (hours: number) => Date.now() - hours * HOUR;
const manages = (actor: Actor, author: string) => actor.id === author || actor.role === "owner" || actor.role === "admin";

/** Элемент доски в том виде, в каком его отдаёт `items.list`. */
interface Item {
  id: string;
  type: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  z?: number;
  text?: string;
  tone?: string;
  shape?: string;
  size?: string;
  x2?: number;
  y2?: number;
  from?: string;
  to?: string;
  arrow?: string;
  route?: string;
  points?: string;
  width?: number;
  emoji?: string;
  image?: string;
  src?: string;
  author: { name: string };
}

let last = 0;
const key = () => `demo${String(++last).padStart(5, "0")}`;
const by = (userId: string) => ({ name: name(userId) });

/** Шаблон, как его положил на доску сотрудник: пустые стикеры заполнены по порядку, у каждого свой автор. */
function filled(template: string, author: string, texts: readonly string[]): Item[] {
  const items = TEMPLATES.find((entry) => entry.name === template)!.items;
  let note = 0;
  return items.flatMap((item): Item[] => {
    if (item.type !== "note") return [{ ...item, author: by(author) }];
    const at = note++;
    const value = texts[at];
    return value ? [{ ...item, text: value, author: by(String((at % 6) + 1)) }] : [];
  });
}

/** Штампы на стикере: сидят на его верхнем крае, как их кладут руками. */
function stamps(items: Item[], text: string, emojis: readonly string[]): Item[] {
  const note = items.find((item) => item.type === "note" && item.text === text)!;
  return emojis.map((emoji, i) => ({ id: key(), type: "stamp", x: note.x + (note.w ?? 200) - 26 - i * 26, y: note.y - 15, z: 100 + i, emoji, author: by(String((i % 6) + 1)) }));
}

const trip = filled("Мозговой штурм", "2", ["Сплав на байдарках по Вуоксе", "Домики в Карелии на выходные", "Алтай: неделя с палатками", "Тбилиси и горы", "База на Селигере с баней", "Калининград и Куршская коса", "Ферма под Тулой: сыр, лошади и тишина", "Петербург: квартирник и ночной катер"]);
const board1: Item[] = [
  ...trip,
  ...stamps(trip, "Домики в Карелии на выходные", ["👍", "👍", "❤️", "🔥", "👍"]),
  ...stamps(trip, "Сплав на байдарках по Вуоксе", ["👍", "🔥", "👍"]),
  ...stamps(trip, "Тбилиси и горы", ["❤️", "👍"]),
  ...stamps(trip, "База на Селигере с баней", ["👍"]),
  ...stamps(trip, "Алтай: неделя с палатками", ["🤔"]),
  { id: key(), type: "text", x: 0, y: -110, w: 620, text: "Куда едем на летний выезд?", size: "l", author: by("2") },
  // Обведённый от руки вопрос и стрелка к нему
  { id: key(), type: "draw", x: 640, y: -118, w: 250, h: 56, z: 50, tone: "red", width: 3, points: "6,30 20,12 60,4 120,2 190,6 236,20 246,36 230,48 180,54 110,56 50,52 14,44 4,32 10,20 30,10", author: by("3") },
  { id: key(), type: "text", x: 668, y: -104, w: 200, text: "до 40 человек, июль", size: "s", tone: "red", author: by("3") },
];

const board2 = filled("Ретроспектива", "1", ["Выпустили опросы в срок", "Демо для клиентов прошло без сбоев", "Задачи приходили без описания", "Два созвона подряд каждое утро", "Писать итоги встреч в тред", "", "Дарья: шаблон задачи к пятнице"]);
board2.push(...stamps(board2, "Задачи приходили без описания", ["👍", "👍", "👍"]), ...stamps(board2, "Писать итоги встреч в тред", ["👍", "❤️"]));

const steps = ["Заявка", "Проверка бюджета", "До 50\u00a0000\u00a0₽?", "Счёт в оплату", "Согласование директора", "Закупка", "Ждём решения"];
let step = 0;
const board3: Item[] = TEMPLATES.find((entry) => entry.name === "Блок-схема")!.items.map((item) => ({ ...item, text: item.type === "shape" ? steps[step++] : item.text, author: by("4") }));

const board4 = filled("Планёрка", "6", ["Сверстал экран настроек", "Разобрал отзывы за неделю", "", "", "Делаю импорт из таблицы", "Пишу тесты на оплату", "", "", "Жду макеты для отчётов"]);

// Сравнение вариантов: таблица, картинка со схемой проезда и стикер с итогом. Картинка нарисована здесь же, чтобы пример
// не зависел от чужих файлов
const route = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300"><rect width="480" height="300" fill="#e8f1ea"/><path d="M0 210c80-40 130 20 210-10s120-70 270-40v140H0z" fill="#cfe3f5"/><path d="M40 250C120 120 250 230 330 110s90-60 120-70" fill="none" stroke="#6b7a90" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/><circle cx="40" cy="250" r="10" fill="#4c6fff"/><circle cx="450" cy="40" r="10" fill="#e5484d"/><path d="M150 70l26 46h-52zM196 82l20 34h-40z" fill="#8fb89a"/></svg>'
)}`;
const board6: Item[] = [
  { id: key(), type: "text", x: 0, y: -64, w: 640, text: "Три варианта: что по дороге и деньгам", size: "l", author: by("2") },
  {
    id: key(),
    type: "table",
    x: 0,
    y: 0,
    w: 640,
    h: 160,
    z: 1,
    tone: "blue",
    text: ["Вариант\tДорога\tЦена на человека\tГолоса", "Домики в Карелии\t5 часов на поезде\t14\u00a0000\u00a0₽\t5", "Сплав по Вуоксе\t2 часа на автобусе\t9\u00a0500\u00a0₽\t3", "Тбилиси и горы\t3 часа на самолёте\t38\u00a0000\u00a0₽\t2"].join("\n"),
    author: by("2"),
  },
  { id: key(), type: "image", x: 680, y: 0, w: 320, h: 200, z: 2, image: "00000000-0000-4000-8000-000000000001", src: route, author: by("3") },
  { id: key(), type: "text", x: 680, y: 212, w: 320, text: "Дорога до домиков: поезд и час на автобусе", size: "s", author: by("3") },
  { id: key(), type: "note", x: 0, y: 200, w: 200, h: 200, z: 3, text: "Берём Карелию: дешевле самолёта и без пересадок", tone: "green", author: by("1") },
  { id: key(), type: "stamp", x: 160, y: 186, z: 100, emoji: "👍", author: by("4") },
  { id: key(), type: "stamp", x: 134, y: 186, z: 101, emoji: "🎉", author: by("6") },
];

interface Board {
  id: number;
  title: string;
  author: string;
  locked?: boolean;
  touched: number;
}
const boards: Board[] = [
  { id: 1, title: "Летний выезд: куда едем", author: "2", touched: ago(0.1) },
  { id: 2, title: "Ретроспектива ноября", author: "1", touched: ago(3) },
  { id: 3, title: "Как проходит заявка на закупку", author: "4", touched: ago(27) },
  { id: 4, title: "Планёрка продукта, 11 декабря", author: "6", locked: true, touched: ago(70) },
  { id: 5, title: "Темы для январского митапа", author: "1", touched: ago(200) },
  { id: 6, title: "Летний выезд: сравнение вариантов", author: "2", touched: ago(1) },
];
/** Адреса картинок, загруженных в этом окне: в Пачке их выдаёт `ctx.files.url`. */
const uploaded = new Map<string, string>();
const store = new Map<number, Item[]>([
  [1, board1],
  [2, board2],
  [3, board3],
  [4, board4],
  [5, []],
  [6, board6],
]);

/** Миниатюра, как её собирает `boards.snapshot`: крупные элементы без рисунков, штампов и текста стикеров. */
const thumb = (items: Item[]) =>
  items
    .filter((item) => ["section", "image", "table", "note", "shape", "text", "line"].includes(item.type))
    .slice(0, 80)
    .map(({ author: _author, points: _points, image: _image, src: _src, ...item }) => ({ ...item, text: item.type === "text" ? item.text?.slice(0, 40) : item.type === "table" ? item.text?.replace(/[^\t\n]/g, "") : undefined }));

/** Исписанная доска: шесть областей по двадцать стикеров и штампы на каждом третьем. */
const busy: Item[] = Array.from({ length: 6 }, (_, zone) => {
  const [x, y] = [(zone % 3) * 1160, Math.floor(zone / 3) * 1000];
  const notes = Array.from({ length: 20 }, (_, i): Item => ({ id: key(), type: "note", x: x + 24 + (i % 5) * 216, y: y + 24 + Math.floor(i / 5) * 216, w: 200, h: 200, z: i, text: `Идея ${zone * 20 + i + 1}: что попробовать в следующем квартале`, tone: ["yellow", "blue", "green", "red", "orange", "purple"][zone], author: by(String((i % 6) + 1)) }));
  return [
    { id: key(), type: "section", x, y, w: 1128, h: 912, text: `Команда ${zone + 1}`, tone: ["yellow", "blue", "green", "red", "orange", "purple"][zone], author: by("1") } satisfies Item,
    ...notes,
    ...notes.filter((_, i) => i % 3 === 0).map((note, i): Item => ({ id: key(), type: "stamp", x: note.x + 160, y: note.y - 14, emoji: i % 2 ? "👍" : "❤️", author: by(String((i % 6) + 1)) })),
  ];
}).flat();

export default definePreview(api, {
  actor: { id: "1", role: "user" },
  data: {
    people: {
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    boards: {
      list: (_args, { actor }) =>
        [...boards]
          .sort((a, b) => b.touched - a.touched)
          .map((board) => {
            const items = store.get(board.id) ?? [];
            return {
              id: board.id,
              title: board.title,
              author: name(board.author),
              mine: board.author === actor.id,
              locked: !!board.locked,
              touched: board.touched,
              count: items.length,
              thumb: thumb(items),
              faces: [...new Set(items.map((item) => item.author.name))].slice(0, 4).map((value) => ({ name: value })),
            };
          }),
      get: ({ id }, { actor }) => {
        const board = boards.find((x) => x.id === id);
        if (!board) return fail("not_found", "Доску удалили или она ещё не создана", 404);
        return { id: board.id, title: board.title, author: name(board.author), me: name(actor.id), canManage: manages(actor, board.author), locked: !!board.locked, link: `https://app.pachca.com/apps/whiteboard/boards/${board.id}` };
      },
      create: ({ title, items }, { actor }) => {
        const id = Math.max(0, ...boards.map((board) => board.id)) + 1;
        boards.push({ id, title, author: actor.id, touched: Date.now() });
        store.set(id, (items ?? []).map((item) => ({ ...item, author: by(actor.id) })));
        return id;
      },
      update: ({ id, title, locked }) => {
        const board = boards.find((x) => x.id === id);
        if (board) Object.assign(board, title !== undefined ? { title } : {}, locked !== undefined ? { locked } : {});
      },
      remove: ({ id }) => {
        boards.splice(boards.findIndex((x) => x.id === id), 1);
      },
    },
    items: {
      list: ({ board }) => store.get(Number(board)) ?? fail("not_found", "Доску удалили или она ещё не создана", 404),
      upload: ({ filename }) => {
        const sample = file(filename);
        uploaded.set(sample.id, sample.url);
        return { uploadUuid: sample.id, uploadUrl: sample.url, strategy: ["upload_url" as const] };
      },
      apply: ({ board, changes }, { actor }) => {
        const items = new Map((store.get(Number(board)) ?? []).map((item) => [item.id, item]));
        for (const change of changes) {
          if (change.type === "add" && change.item) items.set(change.item.id, { ...change.item, author: by(actor.id), ...(change.item.image && uploaded.has(change.item.image) ? { src: uploaded.get(change.item.image) } : {}) });
          else if (change.type === "remove" && change.id) items.delete(change.id);
          else if (change.type === "set" && change.id && change.patch && items.has(change.id)) items.set(change.id, { ...items.get(change.id)!, ...change.patch });
        }
        store.set(Number(board), [...items.values()]);
      },
    },
    share: {
      chats: [
        { value: "1", label: "Продукт" },
        { value: "2", label: "Маркетинг и продажи" },
        { value: "3", label: "Вся команда" },
      ],
      send: "bot",
    },
  },
  shots: [
    { path: "/", name: "boards" },
    { path: "/", name: "boards-mine", click: ["Мои"] },
    { path: "/", name: "boards-empty", data: { boards: { list: [] } } },
    { path: "/", name: "boards-loading", data: { boards: { list: pending } } },
    { path: "/", name: "error", data: { boards: { list: fail("forbidden", "Приложение доступно только сотрудникам", 403) } } },
    { path: "/", name: "new", click: ["Новая доска"] }, // название и выбор шаблона
    { path: "/boards/1", name: "board" }, // мозговой штурм: стикеры с авторами, штампы-голоса, рисунок от руки
    { path: "/boards/1", name: "note-tool", click: ["Стикер (N)"] }, // инструмент выбран: над панелью цвета бумаги
    { path: "/boards/1", name: "draw-tool", click: ["Рисование (P)"] },
    { path: "/boards/1", name: "stamp-tool", click: ["Штамп (E)"] },
    // С пустой доски: её кнопка видна при любой ширине, а «Шаблоны» в панели инструментов на узком экране стоят под «Ещё»
    { path: "/boards/5", name: "templates", click: ["Начать с шаблона"] },
    { path: "/boards/1", name: "results", click: ["Что ещё сделать с доской", "Итоги голосования"] },
    { path: "/boards/1", name: "share", click: ["Отправить в чат"] },
    { path: "/boards/1", name: "manager", actor: { id: "2", role: "user" }, click: ["Что ещё сделать с доской"] },
    { path: "/boards/2", name: "retro" },
    { path: "/boards/3", name: "flowchart" },
    { path: "/boards/6", name: "table" }, // таблица с шапкой, картинка и стикер с итогом
    { path: "/boards/4", name: "locked" }, // только просмотр: панели инструментов нет
    { path: "/boards/5", name: "empty" }, // пустая доска зовёт начать с шаблона
    { path: "/boards/5", name: "empty-results", click: ["Что ещё сделать с доской", "Итоги голосования"] },
    { path: "/boards/1", name: "busy", data: { items: { list: busy } } }, // 150 элементов
    { path: "/boards/1", name: "loading", data: { items: { list: pending } } },
    { path: "/boards/404", name: "missing" }, // доску удалили
  ],
});
