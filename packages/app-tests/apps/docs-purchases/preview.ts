import type { FileId } from "@pachca/app-sdk";
import { definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { CATEGORIES, DEFAULT_STAGES, LIMITS, MAX_STAGES, isColor, type Stage } from "./shared/board";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["3", "Лев Ковалёв"],
  ["4", "Анна Смирнова"],
  ["5", "Тимур Галиев"],
]);

/** Фото есть не у всех: у остальных на его месте инициалы. */
const photos: Record<string, string> = {}; // фото на снимках нет: у всех цветные инициалы

/** В аудитории «Редакторы этапов», как `isEditor` на сервере. */
const isEditor = (actor: Actor) => actor.audiences?.includes("editors") ?? false;
const ago = (hours: number) => Date.now() - hours * 3_600_000;

/** Счёт к оплаченной заявке: длинное название файла. */
const INVOICE = "Счёт № 418 от 12 декабря, ООО «Кофейный двор».pdf";

let next = 9;
/** Все три колонки, длинное название, сумма в миллион и в сто рублей. Заявка Льва Ковалёва в «Новых»: её он может убрать сам. */
const requests: { _id: number; _creationTime: number; title: string; sum: number; category: string; comment?: string; status: string; chat?: number; author: string; invoice?: FileId }[] = [
  { _id: 8, _creationTime: ago(1), title: "Ноутбук для дизайнера", sum: 189_990, category: "hardware", comment: "Договорились о рассрочке на три месяца, ждём счёт от поставщика", status: "new", chat: 1, author: "3" },
  {
    _id: 7,
    _creationTime: ago(5),
    title: "Годовая подписка на сервис видеозвонков для всего отдела продаж с записью встреч и расшифровкой",
    sum: 1_250_000,
    category: "software",
    status: "new",
    chat: 2, author: "2",
  },
  { _id: 6, _creationTime: ago(26), title: "Батарейки для мышек", sum: 100, category: "office", status: "new", chat: 3, author: "4" },
  { _id: 5, _creationTime: ago(50), title: "Кресло в переговорную", sum: 34_500, category: "office", comment: "Старое сломалось, сидим на табуретке", status: "approval", chat: 4, author: "1" },
  { _id: 4, _creationTime: ago(75), title: "Монитор 27 дюймов", sum: 42_000, category: "hardware", status: "approval", chat: 5, author: "5" },
  { _id: 3, _creationTime: ago(170), title: "Кофе в офис на месяц", sum: 8_400, category: "office", status: "paid", chat: 6, author: "4", invoice: file(INVOICE).id as FileId },
  { _id: 2, _creationTime: ago(220), title: "Лицензия редактора схем", sum: 15_600, category: "software", status: "paid", chat: 7, author: "2" },
  { _id: 1, _creationTime: ago(400), title: "Наушники для поддержки", sum: 27_300, category: "hardware", status: "paid", chat: 8, author: "3" },
];

let nextComment = 6;
/** Обсуждение ноутбука: подряд два от одного автора, длинное от длинного имени. У Кресла один комментарий. */
const comments: { _id: number; _creationTime: number; request: number; author: string; text: string }[] = [
  { _id: 1, _creationTime: ago(30), request: 8, author: "2", text: "Посмотрел модели: у этой матовый экран и 32 ГБ памяти, для макетов хватит с запасом. Есть дешевле на 20 тысяч, но там глянец." },
  { _id: 2, _creationTime: ago(28), request: 8, author: "3", text: "Берём эту, глянец бликует под лампами" },
  { _id: 3, _creationTime: ago(27), request: 8, author: "3", text: "Счёт пришлю, как только поставщик ответит" },
  { _id: 4, _creationTime: ago(2), request: 8, author: "1", text: "Хорошо, жду счёт и отправлю на согласование." },
  { _id: 5, _creationTime: ago(40), request: 5, author: "5", text: "Могу забрать кресло со склада сам" },
];

/** Этапы доски: пока их не меняли, те же, что по умолчанию. */
let stages: Stage[] = DEFAULT_STAGES.map((s) => ({ ...s }));
let nextStage = 1;
/** Четыре этапа: между согласованием и оплатой «Ждём доставку», кресло уже едет. */
const fourStages: Stage[] = [...DEFAULT_STAGES.slice(0, 2), { key: "delivery", name: "Ждём доставку", color: "#8739E5" }, DEFAULT_STAGES[2]!];

const member = (id: string) => ({ name: people.get(id) ?? "Сотрудник", src: photos[id] });

const THINGS = ["Картриджи для принтера", "Стулья", "Кабели и переходники", "Флипчарт", "Вода и стаканы", "Лампы для столов", "Шредер", "Беспроводные мышки"];
/** Сорок заявок: длинные колонки и прокрутка доски. */
const many = Array.from({ length: 40 }, (_, i) => ({
  _id: 100 + i,
  _creationTime: ago(i * 3),
  title: `${THINGS[i % THINGS.length]}, ${(i % 4) + 2} этаж`,
  sum: 1_500 + i * 2_750,
  category: Object.keys(CATEGORIES)[i % 3]!,
  status: DEFAULT_STAGES[i % 3]!.key,
  author: String((i % 5) + 1),
  chat: 100 + i,
  comments: i % 4,
  authorName: people.get(String((i % 5) + 1)) ?? "Сотрудник",
  authorPhoto: photos[String((i % 5) + 1)],
}));

const boardOf = (list: Stage[], moved: Record<number, string> = {}) => ({
  stages: list,
  requests: requests.map((r) => ({
    ...r,
    status: moved[r._id] ?? r.status,
    comments: comments.filter((c) => c.request === r._id).length,
    authorName: people.get(r.author) ?? "Сотрудник",
    authorPhoto: photos[r.author],
  })),
});

const stageOf = (key: string) => stages.find((s) => s.key === key);
const checkStage = (name: string, color: string) => {
  if (!name.trim() || name.trim().length > LIMITS.stage) return fail("bad_name", `Название этапа от 1 до ${LIMITS.stage} символов`);
  if (!isColor(color)) return fail("bad_color", "Выберите цвет этапа");
};

export default definePreview(api, {
  actor: { id: "1", role: "user", audiences: ["editors"] },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: actor.role === "owner" || actor.role === "admin" }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    requests: {
      board: (_args, { actor }) => ({ ...boardOf(stages), editor: isEditor(actor) }),
      create: (args, { actor }) => {
        const title = args.title.trim();
        if (!title || title.length > LIMITS.title) return fail("bad_title", `Название от 1 до ${LIMITS.title} символов`);
        if (!Number.isInteger(args.sum) || args.sum < 1 || args.sum > 1e9) return fail("bad_sum", "Сумма в рублях, без копеек");
        if (!Object.hasOwn(CATEGORIES, args.category)) return fail("bad_category", "Выберите категорию");
        const status = args.status ?? stages[0]!.key;
        requests.unshift({ _id: next++, _creationTime: Date.now(), title, sum: args.sum, category: args.category, status, chat: next, author: actor.id, comment: args.comment?.trim() || undefined });
      },
      update: ({ id, title, sum, category, comment }, { actor }) => {
        const request = requests.find((r) => r._id === id);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        if (!title.trim() || title.trim().length > LIMITS.title) return fail("bad_title", `Название от 1 до ${LIMITS.title} символов`);
        Object.assign(request, { title: title.trim(), sum, category, comment: comment?.trim() || undefined });
      },
      move: ({ id, status }, { actor }) => {
        const request = requests.find((r) => r._id === id);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        if (!stageOf(status)) return fail("bad_status", "Такого этапа уже нет");
        request.status = status;
      },
      remove: ({ id }, { actor }) => {
        const i = requests.findIndex((r) => r._id === id);
        if (i < 0) return;
        requests.splice(i, 1);
      },
      invoice: ({ id }) => {
        const request = requests.find((r) => r._id === id);
        return request?.invoice ? { name: INVOICE, size: 248_000, url: file(INVOICE).downloadUrl } : null;
      },
      invoiceUpload: ({ filename }, { actor }) => {
        return { uploadUuid: file(filename).id, uploadUrl: file(filename).url, strategy: ["upload_url" as const] };
      },
      setInvoice: ({ id, file }) => {
        const request = requests.find((r) => r._id === id);
        if (!request) return fail("not_found", "Заявка не найдена", 404);
        request.invoice = (file ?? undefined) as FileId | undefined;
      },
    },
    stages: {
      list: (_args, { actor }) => {
        if (!isEditor(actor)) return fail("forbidden", "Этапы настраивают редакторы этапов", 403);
        return stages;
      },
      save: ({ stages: next }) => {
        if (!next.length) return fail("last_stage", "На доске должен остаться хотя бы один этап");
        if (next.length > MAX_STAGES) return fail("too_many", `Максимум ${MAX_STAGES} этапов`);
        for (const s of next) {
          const bad = checkStage(s.name, s.color);
          if (bad) return bad;
        }
        const gone = stages.find((s) => !next.some((n) => n.key === s.key) && requests.some((r) => r.status === s.key));
        if (gone) return fail("not_empty", `Сначала перенесите заявки из этапа «${gone.name}»`, 409);
        stages = next.map((s) => ({ key: stageOf(s.key) ? s.key : `s${nextStage++}`, name: s.name.trim(), color: s.color }));
      },
      update: ({ key, name, color }) => {
        const bad = checkStage(name, color);
        if (bad) return bad;
        const stage = stageOf(key);
        if (!stage) return fail("not_found", "Этап уже удалили", 404);
        Object.assign(stage, { name: name.trim(), color });
      },
      reorder: ({ key, to }) => {
        const stage = stageOf(key);
        if (!stage) return fail("not_found", "Этап уже удалили", 404);
        stages = stages.filter((s) => s !== stage);
        stages.splice(to, 0, stage);
      },
      remove: ({ key }) => {
        const stage = stageOf(key);
        if (!stage) return fail("not_found", "Этап уже удалили", 404);
        if (stages.length === 1) return fail("last_stage", "На доске должен остаться хотя бы один этап");
        if (requests.some((r) => r.status === key)) return fail("not_empty", `Сначала перенесите заявки из этапа «${stage.name}»`, 409);
        stages = stages.filter((s) => s !== stage);
      },
    },
    comments: {
      list: ({ request }, { actor }) => ({
        comments: comments
          .filter((c) => c.request === request)
          .map((c) => ({ _id: c._id, _creationTime: c._creationTime, text: c.text, authorName: member(c.author).name, authorPhoto: member(c.author).src })),
      }),
      add: ({ request, text }, { actor }) => {
        if (!text.trim() || text.trim().length > LIMITS.comment) return fail("bad_text", `Комментарий от 1 до ${LIMITS.comment} символов`);
        comments.push({ _id: nextComment++, _creationTime: Date.now(), request, author: actor.id, text: text.trim() });
      },
    },
  },
  shots: [
    { path: "/", name: "board" }, // редактор этапов (аудитория editors): «Настройки» и «…» у колонок
    { path: "/", name: "new", click: ["Заявка"] }, // окно «Новая заявка»
    { path: "/", name: "many", data: { requests: { board: { stages: DEFAULT_STAGES, editor: true, requests: many } } } },
    { path: "/", name: "empty", data: { requests: { board: { stages: DEFAULT_STAGES, editor: true, requests: [] } } } }, // «Заявок пока нет»
    { path: "/", name: "loading", data: { requests: { board: pending } } },
    { path: "/", name: "error", data: { requests: { board: fail("platform_function_error", "Сбой в функции", 500) } } },
    { path: "/", name: "board-employee", actor: { id: "3", role: "user" } }, // без «Настроек» и меню колонок, остальное как у всех
    { path: "/", name: "stages", click: ["Настройки"] }, // окно этапов: число заявок, меню строки, «Добавить этап»
    { path: "/", name: "stage-new", click: ["Настройки", "Добавить этап"] }, // новый этап: выбор цвета и название, сохранённые текстом
    { path: "/", name: "stage-color", click: ["Настройки", "Добавить этап", "Цвет: вариант 4, Бирюзовый"] }, // выбор цвета нового этапа // правка названия и цвета
    { path: "/", name: "column-menu", click: ["Этап «Новые»"] },
    { path: "/", name: "stage-edit", click: ["Этап «Новые»", "Изменить"] }, // «Изменить» из меню колонки: название и цвет // меню колонки: изменить, переставить, удалить
    { path: "/", name: "four-stages", data: { requests: { board: () => ({ ...boardOf(fourStages, { 5: "delivery" }), editor: true }) } } },
    { path: "/requests/8", name: "request" }, // панель заявки: вкладка «Заявка»
    { path: "/requests/8", name: "request-stage", click: ["Этап"] }, // этап выбором под названием
    { path: "/requests/8", name: "request-comments", click: ["Комментарии"] }, // вкладка «Комментарии»: обсуждение по дням
    {
      path: "/requests/8",
      name: "request-discussion",
      click: ["Комментарии"],
      // длинное обсуждение: поле ответа держится внизу панели, сообщения уходят под него
      data: {
        comments: {
          list: (_args, { actor }) => ({
            comments: Array.from({ length: 12 }, (_, i) => ({
              _id: 100 + i,
              _creationTime: ago(24 - i * 2),
              text: i % 3 ? "Уточнил у поставщика, ответ к вечеру." : "Нашёл ещё вариант с матовым экраном, сравню цены и напишу сюда.",
              authorName: member(String((i % 5) + 1)).name,
              authorPhoto: member(String((i % 5) + 1)).src,
            })),
          }),
        },
      },
    },
    { path: "/requests/3", name: "invoice" }, // оплаченная со счётом
    { path: "/requests/2", name: "paid" }, // заявка без счёта: любой сотрудник прикладывает файл
    { path: "/requests/2", name: "paid-employee", actor: { id: "3", role: "user" } }, // счёт прикладывает и обычный сотрудник
    { path: "/requests/6", name: "comments-loading", click: ["Комментарии"], data: { comments: { list: pending } } },
  ],
});
