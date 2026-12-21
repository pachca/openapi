import { day, definePreview, fail, file, pending, type Actor } from "@pachca/app-sdk/preview";
import { api } from "./_generated/api";
import { pollBlocks, pollHeight } from "./shared/card";
import { remindAt } from "./shared/terms";

/** Имена придуманы: файл уходит с исходниками версии. Длинное имя ломает узкую вёрстку. */
const people = [
  { id: "1", name: "Мария Белова", tags: ["Продукт", "Руководители"] },
  { id: "2", name: "Константин Александрович Преображенский-Оболенский", tags: ["Разработка", "Руководители"] },
  { id: "3", name: "Лев Ковалёв", tags: ["Разработка"] },
  { id: "4", name: "Анна Смирнова", tags: ["Поддержка"] },
  { id: "5", name: "Тимур Галиев", tags: ["Разработка"] },
  { id: "6", name: "Вера Никитина", tags: ["Поддержка"] },
  { id: "7", name: "Олег Воронцов", tags: ["Продукт", "Дизайн"] },
  { id: "8", name: "Светлана Орлова", tags: ["Поддержка"] },
  { id: "9", name: "Георгий Абдуллаев", tags: [] as string[] }, // без тегов: на экране голосов он в группе «Без тегов»
];

/** Чаты сотрудника. В Пачке их и участников приложение читает от его имени. */
const chats = [
  { id: "1", name: "Вся команда", members: people.map((p) => p.id) },
  { id: "2", name: "Разработка и поддержка клиентов с очень длинным названием чата", members: ["1", "2", "3", "5", "9"] },
  { id: "3", name: "Дизайн", members: ["1", "7"] },
];

const HOUR = 3_600_000;
const now = Date.now();
const at = (days: number) => new Date(`${day(days)}T18:00`).getTime();

interface Sample {
  id: number;
  question: string;
  description?: string;
  explanation?: string;
  author: string;
  created: number;
  closesAt?: number;
  closedAt?: number;
  /** Срок назначили заново: от этой минуты считается час напоминания */
  termSetAt?: number;
  /** Напоминание перед концом выключено */
  silent?: boolean;
  multiple?: boolean;
  anonymous?: boolean;
  quiz?: boolean;
  afterClose?: boolean;
  addOptions?: boolean;
  invited?: string[];
  chat?: { id: string; name: string };
  reminders?: number;
  options: { id: number; label: string; image?: string; voters: string[]; correct?: boolean; addedBy?: string }[];
}

let nextId = 100;
const polls: Sample[] = [
  {
    id: 1,
    question: "Что делаем первым в следующем квартале?",
    description: "Берём **одну** большую задачу. Остальные останутся в очереди.",
    author: "1",
    created: now - 50 * HOUR,
    closesAt: at(3),
    addOptions: true,
    options: [
      { id: 1, label: "Мобильное приложение для склада", voters: ["1", "2", "4", "5"] },
      { id: 2, label: "Отчёты для бухгалтерии с выгрузкой в таблицы и отправкой на почту каждый понедельник", voters: ["3", "7"] },
      { id: 3, label: "Обучение новых сотрудников", voters: [], addedBy: "4" },
    ],
  },
  {
    id: 2,
    question: "Где празднуем конец года?",
    author: "4",
    created: now - 5 * HOUR,
    closesAt: now + 20 * HOUR,
    multiple: true,
    options: [
      { id: 4, label: "Лофт в центре", image: file("loft.jpg").url, voters: ["2", "6"] },
      { id: 5, label: "Загородная база", image: file("base.jpg").url, voters: ["2", "3", "9"] },
      { id: 6, label: "Боулинг", image: file("bowling.jpg").url, voters: [] },
      { id: 7, label: "", image: file("karaoke.jpg").url, voters: ["6"] },
    ],
  },
  {
    id: 3,
    question: "Насколько вас устраивает расписание созвонов?",
    author: "2",
    created: now - 30 * HOUR,
    anonymous: true,
    afterClose: true,
    options: [
      { id: 8, label: "Всё устраивает", voters: ["3", "4"] },
      { id: 9, label: "Созвонов слишком много", voters: ["5", "6", "7"] },
      { id: 10, label: "Хочется утром", voters: ["8"] },
    ],
  },
  {
    id: 4,
    question: "В каком году открыли первый офис компании?",
    author: "7",
    created: now - 96 * HOUR,
    closedAt: now - 24 * HOUR,
    quiz: true,
    explanation: "До 2019 года команда работала из дома, первый офис сняли к приходу десятого сотрудника.",
    options: [
      { id: 11, label: "2017", voters: ["1", "3"] },
      { id: 12, label: "2019", voters: ["2", "4", "5", "6"], correct: true },
      { id: 13, label: "2021", voters: ["8"] },
    ],
  },
  {
    id: 5,
    question: "Когда удобнее общий созвон по итогам года?",
    author: "5",
    created: now - 2 * HOUR,
    closesAt: now + 5 * HOUR + 60_000,
    invited: chats[1]!.members, // опрос для участников чата
    chat: { id: chats[1]!.id, name: chats[1]!.name },
    options: [
      { id: 14, label: "Вторник, 11:00", voters: ["5", "9"] },
      { id: 15, label: "Среда, 16:00", voters: ["3"] },
      { id: 16, label: "Четверг, 10:00", voters: [] },
    ],
  },
  {
    id: 6,
    question: "Какой мерч заказываем к весне?",
    author: "1",
    created: now - 200 * HOUR,
    closedAt: now - 72 * HOUR,
    reminders: 1,
    options: [
      { id: 17, label: "Худи", voters: ["1", "2", "3", "5", "9"] },
      { id: 18, label: "Термокружка", voters: ["4", "6"] },
      { id: 19, label: "Рюкзак", voters: ["7", "8"] },
    ],
  },
];

const isAdmin = (actor: Actor) => actor.role === "owner" || actor.role === "admin";
/** Фото есть не у всех: у остальных на его месте инициалы. */
const photoOf = (id: string) => (["3", "5", "8"].includes(id) ? file(`${id}.png`).url : undefined);
const person = (id: string) => ({ ...(people.find((p) => p.id === id) ?? { id, name: "Сотрудник", tags: [] }), src: photoOf(id) });
const audienceOf = (poll: Sample) => poll.invited ?? people.map((p) => p.id);
const votersOf = (poll: Sample) => [...new Set(poll.options.flatMap((o) => o.voters))];
const closedOf = (poll: Sample) => !!poll.closedAt || (poll.closesAt !== undefined && poll.closesAt < Date.now());
const find = (id: number) => polls.find((p) => p.id === id);
const missing = () => fail("not_found", "Опрос удалён или ещё не создан", 404);

/** Видны ли сотруднику чужие голоса: то же правило, что на сервере. */
function shows(poll: Sample, actor: Actor) {
  const voted = poll.options.some((o) => o.voters.includes(actor.id));
  return closedOf(poll) || (!poll.anonymous && !poll.afterClose && (voted || !audienceOf(poll).includes(actor.id)));
}

function row(poll: Sample, actor: Actor) {
  const voters = votersOf(poll);
  const showResults = shows(poll, actor);
  return {
    id: poll.id,
    question: poll.question,
    author: person(poll.author).name,
    mine: poll.author === actor.id,
    closed: closedOf(poll),
    closesAt: poll.closesAt,
    closedAt: poll.closedAt,
    created: poll.created,
    voters: voters.length,
    audience: audienceOf(poll).length,
    voted: voters.includes(actor.id),
    canVote: audienceOf(poll).includes(actor.id),
    multiple: !!poll.multiple,
    anonymous: !!poll.anonymous,
    quiz: !!poll.quiz,
    showResults,
    options: poll.options.map((o) => ({
      label: o.label,
      votes: showResults ? o.voters.length : undefined,
      mine: o.voters.includes(actor.id),
      right: poll.quiz && showResults && (voters.includes(actor.id) || closedOf(poll)) ? !!o.correct : undefined,
    })),
    faces: poll.anonymous ? [] : voters.slice(0, 3).map((id) => ({ name: person(id).name, src: photoOf(id) })),
  };
}

/** Ответ функции polls.get. */
function detail(poll: Sample, actor: Actor) {
  const voters = votersOf(poll);
  const audience = audienceOf(poll);
  const mine = poll.options.filter((o) => o.voters.includes(actor.id)).map((o) => o.id);
  const closed = closedOf(poll);
  const canVote = audience.includes(actor.id);
  const canManage = poll.author === actor.id || isAdmin(actor);
  const showResults = shows(poll, actor);
  const reveal = !!poll.quiz && showResults && (mine.length > 0 || closed);
  const right = poll.options.filter((o) => o.correct).map((o) => o.id);
  return {
    id: poll.id,
    question: poll.question,
    description: poll.description,
    explanation: reveal ? poll.explanation : undefined,
    author: person(poll.author),
    created: poll.created,
    link: `https://app.pachca.com/app/1/polls/${poll.id}`,
    everyone: !poll.invited,
    chat: poll.chat,
    multiple: !!poll.multiple,
    anonymous: !!poll.anonymous,
    addOptions: !!poll.addOptions,
    revote: !poll.quiz,
    quiz: !!poll.quiz,
    afterClose: !!poll.afterClose,
    remindsAt: (!poll.silent && poll.closesAt !== undefined && remindAt(poll.termSetAt ?? poll.created, poll.closesAt)) || undefined,
    closed,
    closesAt: poll.closesAt,
    closedAt: poll.closedAt,
    canVote,
    canManage,
    reminders: poll.reminders ?? 0,
    remindedAt: poll.reminders ? Date.now() : undefined,
    mine,
    showResults,
    voters: voters.length,
    audience: audience.length,
    options: poll.options.map((o) => ({
      id: o.id,
      label: o.label,
      image: o.image,
      votes: showResults ? o.voters.length : undefined,
      voters: showResults && !poll.anonymous ? o.voters.map(person) : undefined,
      correct: reveal ? !!o.correct : undefined,
      addedBy: o.addedBy && !poll.anonymous ? person(o.addedBy).name : undefined,
    })),
    turnout: showResults
      ? [
          { day: day(-2), voters: Math.ceil(voters.length / 2) },
          { day: day(-1), voters: voters.length },
        ]
      : [],
    answeredRight: reveal ? voters.filter((id) => right.every((option) => poll.options.find((o) => o.id === option)!.voters.includes(id))).length : undefined,
    waiting: canManage && !poll.anonymous ? audience.filter((id) => !voters.includes(id)).map(person) : undefined,
    waitingCount: audience.filter((id) => !voters.includes(id)).length,
  };
}

export default definePreview(api, {
  actor: { id: "1", role: "admin" },
  data: {
    people: {
      me: (_args, { actor }) => ({ id: actor.id, isAdmin: isAdmin(actor) }),
      hello: () => {}, // в Пачке берёт имя из Пачки, здесь имена уже в примерах
    },
    team: {
      list: () => people.map((p) => ({ id: p.id, name: p.name, src: photoOf(p.id), description: p.tags.join(", ") || undefined })),
      refresh: () => {},
    },
    polls: {
      list: (_args, { actor }) => [...polls].sort((a, b) => b.created - a.created).map((poll) => row(poll, actor)),
      get: ({ id }, { actor }) => {
        const poll = find(id);
        return poll ? detail(poll, actor) : missing();
      },
      vote: ({ id, value }, { actor }) => {
        const options = Array.isArray(value) ? value : [value];
        const poll = find(id);
        if (!poll) return missing();
        if (closedOf(poll)) return fail("closed", "Опрос уже завершён", 409);
        for (const option of poll.options) {
          option.voters = option.voters.filter((voter) => voter !== actor.id);
          if (options.includes(option.id)) option.voters.push(actor.id);
        }
      },
      addOption: ({ id, label }, { actor }) => {
        const poll = find(id);
        if (!poll) return missing();
        if (poll.options.some((o) => o.label.toLowerCase() === label.trim().toLowerCase())) return fail("taken", "Такой вариант уже есть", 409);
        poll.options.push({ id: nextId++, label: label.trim(), voters: [], addedBy: actor.id });
      },
    },
    card: {
      poll: ({ id }, { actor }) => {
        const poll = find(id);
        return poll ? { blocks: pollBlocks(id, detail(poll, actor)) } : missing();
      },
    },
    manage: {
      upload: ({ filename }) => ({ uploadUuid: file(filename).id, uploadUrl: file(filename).url, strategy: ["upload_url" as const] }),
      create: (args, { actor }) => {
        const poll: Sample = {
          id: nextId++,
          question: args.question,
          description: args.description,
          explanation: args.quiz ? args.explanation : undefined,
          author: actor.id,
          created: Date.now(),
          closesAt: args.closesAt,
          multiple: args.multiple,
          anonymous: args.anonymous,
          quiz: args.quiz,
          afterClose: args.afterClose || args.anonymous,
          addOptions: args.addOptions && !args.quiz,
          invited: args.everyone ? undefined : [...new Set([actor.id, ...args.invited])],
          chat: args.everyone ? undefined : args.chat,
          options: args.options
            .filter((o) => o.label.trim() || o.image)
            .map((o) => ({ id: nextId++, label: o.label, image: o.image ? file("Картинка варианта.png").url : undefined, correct: o.correct, voters: [] })),
        };
        polls.push(poll);
        return poll.id;
      },
      template: ({ id }, { actor }) => {
        const poll = find(id);
        if (!poll) return missing();
        return {
          question: poll.question,
          description: poll.description,
          explanation: poll.explanation,
          options: poll.options.filter((o) => o.label).map((o) => ({ label: o.label, correct: !!o.correct })),
          pictures: poll.options.some((o) => o.image),
          everyone: !poll.invited,
          chat: poll.chat?.id,
          invited: (poll.invited ?? []).filter((id) => id !== actor.id),
          multiple: !!poll.multiple,
          anonymous: !!poll.anonymous,
          addOptions: !!poll.addOptions,
          revote: !poll.quiz,
          shuffle: false,
          quiz: !!poll.quiz,
          afterClose: !!poll.afterClose,
        };
      },
      close: ({ id }) => {
        const poll = find(id);
        if (poll) poll.closedAt = Date.now();
      },
      reschedule: ({ id, closesAt, autoRemind }) => {
        const poll = find(id);
        if (poll) Object.assign(poll, { closesAt, closedAt: undefined, termSetAt: Date.now(), silent: !autoRemind });
      },
      remove: ({ id }) => {
        const index = polls.findIndex((p) => p.id === id);
        if (index >= 0) polls.splice(index, 1);
      },
    },
    remind: {
      remind: ({ id }) => {
        const poll = find(id);
        if (!poll) return missing();
        poll.reminders = (poll.reminders ?? 0) + 1; // в Пачке бот пишет тем, кто не ответил, здесь сообщений нет
        return audienceOf(poll).length - votersOf(poll).length;
      },
    },
    share: {
      chats: () => chats.map((chat) => ({ value: chat.id, label: chat.name })),
      members: ({ chatId }) => chats.find((chat) => chat.id === chatId)?.members ?? fail("no_access", "Участников этого чата прочитать не получилось: проверьте, что вы в нём состоите", 409),
      // В Пачке пишет бот приложения, если он есть в чате. Здесь он есть только в первом
      send: ({ chatId }) => (chatId === "1" ? ("bot" as const) : ("user" as const)),
    },
  },
  shots: [
    { path: "/", name: "list" },
    { path: "/", name: "list-closed", click: ["Завершённые"] },
    { path: "/", name: "list-mine", click: ["Мои"] },
    { path: "/", name: "list-empty", data: { polls: { list: [] } } },
    { path: "/", name: "list-loading", data: { polls: { list: pending } } },
    { path: "/", name: "error", data: { polls: { list: fail("forbidden", "Приложение доступно только сотрудникам", 403) } } },
    { path: "/new", name: "new" },
    { path: "/new?from=2", name: "new-copy" }, // «Создать такой же»: вопрос, варианты и настройки прежнего опроса
    { path: "/polls/1", name: "poll" },
    { path: "/polls/1", name: "poll-new-voter", actor: { id: "6", role: "user" } }, // итоги ещё скрыты
    { path: "/polls/1?created=true", name: "created" }, // сразу после создания
    { path: "/polls/2", name: "images" },
    { path: "/polls/3", name: "anonymous" },
    { path: "/polls/4", name: "quiz" },
    { path: "/polls/5", name: "invited" }, // для выбранных, срок сегодня
    { path: "/polls/6", name: "closed" },
    { path: "/polls/1", name: "deadline", click: ["Что ещё сделать с опросом", "Изменить срок"] }, // новый срок идущему опросу
    { path: "/polls/6", name: "reopen", click: ["Что ещё сделать с опросом", "Открыть заново"] }, // завершённый опрос открывают заново
  ],
  // Виджет того же опроса в сообщении чата: высота та же, что при отправке в server/share.ts
  widgets: [
    { fn: api.card.poll, args: { id: 1 }, height: pollHeight(polls[0]!), path: "/polls/1", name: "message" },
    { fn: api.card.poll, args: { id: 1 }, height: pollHeight(polls[0]!), path: "/polls/1", name: "message-vote", actor: { id: "6", role: "user" } },
    { fn: api.card.poll, args: { id: 6 }, height: pollHeight(polls.at(-1)!), path: "/polls/6", name: "message-closed" },
  ],
});
