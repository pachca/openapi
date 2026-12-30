/** Источник сообщения и приложение, из которого оно отправлено (если не человеком из клиента). */
export interface PachcaEventApplication {
  readonly id: number;
  readonly name: string;
}

/** Новое сообщение в чате, где есть бот приложения. Собственные сообщения бота не приходят. */
export interface MessageNewEvent {
  readonly type: "message";
  readonly event: "new";
  /** Время отправки вебхука, секунды от эпохи. */
  readonly webhook_timestamp: number;
  readonly id: number;
  /** Где написано: `discussion`, `thread` или `user` (личная переписка). */
  readonly entity_type: "discussion" | "thread" | "user";
  readonly entity_id: number;
  readonly chat_id: number;
  /** Текст сообщения. */
  readonly content: string;
  /** Автор. */
  readonly user_id: number;
  /** Тред, который открыт под сообщением, если он есть. */
  readonly thread: { readonly message_id: number; readonly message_chat_id: number } | null;
  readonly created_at: string;
  readonly parent_message_id: number | null;
  readonly url: string;
  /**
   * Через что отправлено сообщение: `application` от имени сотрудника написала программа, которой он дал доступ, какая именно,
   * сказано в `application`, `personal_token` личный токен сотрудника. `null`, если сотрудник написал сам. Обращение через
   * программу это такое же обращение сотрудника. Отвечать ли на автоматические, решает обработчик.
   */
  readonly source?: string | null;
  readonly application?: PachcaEventApplication | null;
}

/** Нажатие кнопки под сообщением бота приложения. */
export interface ButtonClickEvent {
  readonly type: "button";
  readonly event: "click";
  readonly webhook_timestamp: number;
  readonly message_id: number;
  readonly chat_id: number;
  /** Кто нажал. */
  readonly user_id: number;
  /** Значение `data` нажатой кнопки. */
  readonly data: string;
  /** Одноразовый идентификатор нажатия (открывает форму в течение трёх секунд). */
  readonly trigger_id: string;
}

/** Отправка формы, которую открыл бот приложения. Ответить в форму (закрыть или показать ошибки) обработчик не может: форма закрывается сразу. */
export interface ViewSubmitEvent {
  readonly type: "view";
  readonly event: "submit";
  readonly webhook_timestamp: number;
  readonly chat_id: number | null;
  readonly callback_id: string | null;
  readonly private_metadata: string | null;
  /** Кто отправил форму. */
  readonly user_id: number;
  readonly view_id: string;
  readonly submit_id: string;
  /** Значения полей по их `name`. */
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Начало видеозвонка в чате, где есть бот приложения, или в треде этого чата. Включить запись: `chats.startVideoCallRecording`
 * с `video_room_id` из события, скоуп `video_calls:record`.
 */
export interface VideoCallStartedEvent {
  readonly type: "video_call";
  readonly event: "started";
  readonly webhook_timestamp: number;
  /** Идентификатор звонка. */
  readonly video_room_id: number;
  /** Чат, в котором идёт звонок. */
  readonly chat_id: number;
  /** Кто начал звонок. */
  readonly owner_id: number;
  /** Тред звонка: `id` это сам тред, `chat_id` его чат, `message_id` сообщение, под которым он открыт. */
  readonly thread: {
    readonly id: number;
    readonly chat_id: number;
    readonly message_id: number | null;
    readonly message_chat_id: number | null;
  } | null;
  readonly started_at: string;
}

/** Типы событий: имя это `type.event` из тела вебхука Пачки. */
export interface PachcaEvents {
  "message.new": MessageNewEvent;
  "button.click": ButtonClickEvent;
  "view.submit": ViewSubmitEvent;
  "video_call.started": VideoCallStartedEvent;
}
export type PachcaEventType = keyof PachcaEvents;
export const EVENTS = ["message.new", "button.click", "view.submit", "video_call.started"] as const satisfies readonly PachcaEventType[];

/**
 * Кому адресовано сообщение: `direct` личный диалог с ботом, `mention` упоминание бота, `reply` ответ на его сообщение, `none`
 * остальные сообщения чата.
 */
export type Addressing = "direct" | "mention" | "reply" | "none";
/** По алфавиту: в этом порядке `addressing` пишется в `app.json`. */
export const ADDRESSINGS = ["direct", "mention", "none", "reply"] as const satisfies readonly Addressing[];

/**
 * Какие события получает обработчик. Условия обработчиков одного приложения не пересекаются: сообщения делят по `addressing`,
 * кнопки по `data`, формы по `callback_id`. У сообщений `addressing` обязателен, все сообщения это
 * `["direct", "mention", "reply", "none"]`. Без `data` и `callback_id` обработчик получает все нажатия и все формы.
 */
export type EventMatch =
  | { readonly event: "message.new"; readonly addressing: Addressing | readonly [Addressing, ...Addressing[]]; readonly data?: never; readonly callback_id?: never }
  | { readonly event: "button.click"; readonly data?: string; readonly addressing?: never; readonly callback_id?: never }
  | { readonly event: "view.submit"; readonly callback_id?: string; readonly addressing?: never; readonly data?: never }
  | { readonly event: "video_call.started"; readonly addressing?: never; readonly data?: never; readonly callback_id?: never };

/** Сотрудник обратился сам: нажал кнопку, отправил форму, написал боту, упомянул его или ответил ему. */
export type IsDirect<M> = M extends { readonly event: "button.click" | "view.submit" }
  ? true
  : M extends { readonly addressing: infer A }
    ? [A extends readonly (infer X)[] ? X : A] extends ["direct" | "mention" | "reply"] ? true : false
    : false;

/**
 * Кто в `ctx.actor` обработчика: нажать кнопку и отправить форму может только сотрудник, написать боту может и другой бот, а
 * у остальных сообщений сотрудника нет.
 */
export type EventActor<M, A> = M extends { readonly event: "button.click" | "view.submit" } ? A : IsDirect<M> extends true ? A | null : null;

/** То же по значению: условие `match` из `app.json`. */
export const isDirect = (match: { readonly event: string; readonly addressing?: readonly string[] } | undefined): boolean =>
  match?.event === "button.click" || match?.event === "view.submit" || (!!match?.addressing?.length && !match.addressing.includes("none"));
