import { day, definePreview, fail, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { addDays, isDate, today } from "./shared/dates";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя первым ломает узкую вёрстку. */
const people = new Map([
  ["1", "Мария Белова"],
  ["2", "Константин Александрович Преображенский-Оболенский"],
  ["3", "Ия Ли"],
  ["4", "Анна Смирнова"],
  ["5", "Тимур Галиев"],
  ["6", "Вера Никитина"],
  ["7", "Олег Воронцов"],
  ["8", "Светлана Орлова"],
  ["9", "Георгий Абдуллаев"],
]);

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";

let next = 4;
/** Опрос идёт ещё четыре дня. Ответили шестеро из девяти, у одного варианта голосов нет. */
const poll = { id: 1, question: "Что делаем первым в следующем квартале?", closesOn: day(4), author: "1", remindedOn: null as string | null };
let options = [
  { id: 1, label: "Мобильное приложение для склада", voters: ["1", "2", "4", "5"] },
  { id: 2, label: "Отчёты для бухгалтерии с выгрузкой в таблицы и отправкой на почту каждый понедельник", voters: ["3", "7"] },
  { id: 3, label: "Обучение новых сотрудников", voters: [] as string[] },
];

/** Ответ функции polls.current: голоса и имена первых трёх ответивших. */
function current(actor: Actor) {
  const voted = new Set(options.flatMap((o) => o.voters));
  return {
    id: poll.id,
    question: poll.question,
    closesOn: poll.closesOn,
    remindedOn: poll.remindedOn,
    canRemind: poll.author === actor.id || isAdmin(actor),
    total: voted.size,
    waiting: [...people.keys()].filter((id) => !voted.has(id)).length,
    options: options.map((o) => ({
      id: o.id,
      label: o.label,
      votes: o.voters.length,
      voters: o.voters.slice(0, 3).map((id) => people.get(id) ?? ""),
      mine: o.voters.includes(actor.id),
    })),
  };
}

const COUNTS = [3, 2, 1, 1, 1, 1, 0, 0, 0, 0];
/** Десять вариантов, длинные подписи, ответили все: «Напомнить» не видно. */
const crowded = {
  id: 2,
  question: "Куда поедем на летний выезд всей командой, если бюджет тот же, что в прошлом году, а ехать готовы не дольше четырёх часов?",
  closesOn: day(10),
  remindedOn: null,
  canRemind: true,
  total: 9,
  waiting: 0,
  options: [
    "Загородная база на озере с баней и лодками",
    "Горы",
    "Глэмпинг в лесу",
    "Экскурсия по старому городу с ночёвкой в гостинице у вокзала",
    "Сплав по реке",
    "Конная прогулка",
    "Остаёмся в городе и идём в парк",
    "Дача у кого-нибудь из команды",
    "Морской берег",
    "Не поеду",
  ].map((label, i) => ({
    id: 10 + i,
    label,
    votes: COUNTS[i]!,
    voters: [...people.values()].slice(i, i + COUNTS[i]!),
    mine: i === 0,
  })),
};

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: isAdmin(actor) }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    polls: {
      current: (_args, { actor }) => current(actor),
      vote: ({ option }, { actor }) => {
        if (!options.some((o) => o.id === option)) return fail("not_found", "Опрос не найден", 404);
        if (poll.closesOn < today()) return fail("closed", "Опрос уже закончился", 409);
        for (const o of options) o.voters = o.voters.filter((id) => id !== actor.id);
        options.find((o) => o.id === option)!.voters.push(actor.id);
      },
      create: (args, { actor }) => {
        if (!isAdmin(actor)) return fail("forbidden", "Вопрос задаёт администратор пространства", 403);
        const question = args.question.trim();
        const labels = [...new Set(args.options.map((label) => label.trim()).filter(Boolean))];
        if (!question || question.length > 200) return fail("bad_question", "Вопрос до 200 символов");
        if (labels.length < 2 || labels.length > 10) return fail("bad_options", "Нужно от двух до десяти разных вариантов");
        if (labels.some((label) => label.length > 100)) return fail("bad_options", "Вариант до 100 символов");
        if (!isDate(args.closesOn) || args.closesOn < today()) return fail("bad_date", "День окончания уже прошёл");
        if (args.closesOn > addDays(today(), 365)) return fail("bad_date", "Опрос идёт не дольше года");
        Object.assign(poll, { id: poll.id + 1, question, closesOn: args.closesOn, author: actor.id, remindedOn: null });
        options = labels.map((label) => ({ id: next++, label, voters: [] }));
      },
      remind: (_args, { actor }) => {
        if (poll.author !== actor.id && !isAdmin(actor)) return fail("forbidden", "Напоминает автор опроса", 403);
        if (poll.remindedOn === today()) return fail("reminded", "Сегодня уже напоминали", 409);
        poll.remindedOn = today(); // в Пачке бот пишет тем, кто не ответил, здесь сообщений нет
      },
    },
  },
  shots: [
    { path: "/", name: "poll" },
    { path: "/", name: "new", click: ["Вопрос"] }, // окно «Новый вопрос»
    { path: "/", name: "many", data: { polls: { current: crowded } } },
    { path: "/", name: "closed", data: { polls: { current: (_args, { actor }) => ({ ...current(actor), closesOn: day(-2) }) } } },
    { path: "/", name: "empty", data: { polls: { current: null } } }, // «Опросов пока нет»
    { path: "/", name: "loading", data: { polls: { current: pending } } },
    { path: "/", name: "error", data: { polls: { current: fail("forbidden", "Приложение доступно только сотрудникам", 403) } } },
    { path: "/", name: "employee", actor: { id: "6", role: "user" } }, // без «Вопрос» и «Напомнить»
  ],
});
