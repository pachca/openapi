import { Args, Flags } from '@oclif/core';
import { BaseCommand } from '../../base-command.js';
import { ApiError } from '../../client.js';
import { ProfileNotFoundError, TokenNotFoundError, profileFlag } from '../../profiles.js';
import { ensureFreshToken, isSessionExpired } from '../../token-refresh.js';
import { PAGE, watchThread } from '../../thread-watcher.js';

export default class MessagesWatch extends BaseCommand {
  static override summary = 'Следить за новыми сообщениями в чате или треде';
  static override description = `Следить за чатом или тредом и печатать новые сообщения других участников блоками Markdown, от старых к новым.

Каждая проверка с новыми сообщениями печатает в stdout один блок «## New messages in chat <id>». Текст каждого сообщения стоит в теге <pachca_content_…> со случайным суффиксом.
Без --after-message-id первая проверка только находит последнее сообщение и ничего не печатает. Свои сообщения не печатаются, если не задан --include-own.
Команда работает, пока её не остановят. С --once она завершается с кодом 0 после первой проверки, в которой были новые сообщения.
Остановка печатает строку «## Watching stopped (<причина>)» и следом ошибку с подсказкой: auth (вход или права, код 3), access (чат недоступен, код 1), error (5 неудачных проверок подряд, код 1).
Нужно право messages:read, а для имён авторов users:read: без него в заголовке только user <id>.`;
  static scope = 'messages:read';
  static override examples = [
    '<%= config.bin %> messages watch 12345 --after-message-id 67890',
    '<%= config.bin %> messages watch 12345 --after-message-id 67890 --once',
  ];

  static override args = {
    chat_id: Args.integer({
      description: 'Идентификатор чата или чата треда',
      required: false,
    }),
  };

  static override flags = {
    ...BaseCommand.baseFlags,
    'chat-id': Flags.integer({
      description: 'Идентификатор чата или чата треда',
      min: 1,
    }),
    'after-message-id': Flags.integer({
      description: 'Печатать сообщения после этого. Без флага первая проверка только находит последнее сообщение',
      min: 1,
    }),
    interval: Flags.integer({
      description: 'Секунд между проверками',
      default: 30,
      min: 10,
      max: 86_400,
    }),
    once: Flags.boolean({
      description: 'Завершиться после первой проверки с новыми сообщениями',
      default: false,
    }),
    'include-own': Flags.boolean({
      description: 'Печатать и свои сообщения',
      default: false,
    }),
  };

  // The blocks are the only output on stdout: no spinner in a terminal either.
  protected override getClientFlags() {
    return { ...super.getClientFlags(), quiet: true };
  }

  async run(): Promise<void> {
    const { args, flags } = await this.parse(MessagesWatch);
    this.parsedFlags = flags;
    if ((flags.output && flags.output !== 'json') || flags.plain || flags.columns || flags.quiet) {
      this.validationError([{ message: 'Сообщения выводятся блоками Markdown: форматирование и --quiet не поддерживаются' }]);
    }
    const chatId = flags['chat-id'] ?? args.chat_id;
    if (chatId === undefined) {
      this.validationError([{ message: 'Нужен идентификатор чата: аргумент или --chat-id', flag: 'chat-id' }]);
    }
    if (chatId < 1) {
      this.validationError([{ message: 'Идентификатор чата должен быть больше нуля', flag: 'chat-id' }]);
    }
    const after = flags['after-message-id'];

    if (flags['dry-run']) {
      // The first request of the watch itself, not the token info before it.
      await this.apiRequest({
        method: 'GET',
        path: '/messages',
        query: after === undefined
          ? { chat_id: chatId, limit: 1 }
          : { chat_id: chatId, after_message_id: after, order: 'asc', limit: PAGE },
      });
      return;
    }

    const controller = new AbortController();
    let interrupted = false;
    const stop = () => { interrupted = true; controller.abort(); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    let code: number | null;
    try {
      code = await watchThread({
        chatId,
        after,
        intervalMs: flags.interval * 1_000,
        once: flags.once,
        includeOwn: flags['include-own'],
        signal: controller.signal,
        request: async (opts) => (await this.request(opts)).data,
        write: (text) => new Promise<void>((resolve, reject) => {
          process.stdout.write(text, (error) => error ? reject(error) : resolve());
        }),
        onRetry: (error) => { process.stderr.write(`messages watch: check failed (${error})\n`); },
      });
    } finally {
      process.removeListener('SIGINT', stop);
      process.removeListener('SIGTERM', stop);
    }
    if (interrupted || code === null) {
      // An API call in flight would keep the process alive until its timeout and retries end.
      await Promise.race([
        new Promise<void>((resolve) => { process.stdout.write('', () => resolve()); }),
        new Promise<void>((resolve) => { setTimeout(resolve, 1_000); }),
      ]);
      process.exit(0);
    }
    if (code !== 0) this.exit(code);
  }

  /**
   * An API call with a fresh token. An OAuth session lasts an hour and the CLI renews it
   * only when a command starts, so a watch that runs for hours renews it before each call.
   * A failure carries the hint the stop line shows.
   */
  private async request(opts: { method: string; path: string; query?: Record<string, string | number> }) {
    let auth: ReturnType<BaseCommand['resolveAuth']>;
    try {
      auth = this.resolveAuth();
    } catch (error) {
      // The profile was logged out or removed while the watch ran: only a new login helps.
      if (!(error instanceof TokenNotFoundError || error instanceof ProfileNotFoundError)) throw error;
      const flag = error instanceof ProfileNotFoundError ? profileFlag(error.profileName) : '';
      throw new ApiError({ error: error.message, code: null, type: 'PACHCA_AUTH_ERROR', hint: `pachca auth login${flag}` });
    }
    const { profileName, profile } = auth;
    if (profileName && profile) {
      try {
        await ensureFreshToken(profileName, profile);
      } catch (error) {
        // A network failure during the renewal is tried again with the next check.
        if (!isSessionExpired(error)) throw error;
        throw new ApiError({ error: 'Session expired', code: null, type: 'PACHCA_AUTH_ERROR', hint: `pachca auth login${profileFlag(profileName)}` });
      }
    }
    try {
      return await this.apiRequest(opts);
    } catch (error) {
      if (error instanceof ApiError && error.details.code === 401 && !error.details.hint) {
        error.details.hint = this.reloginHint(false);
      }
      throw error;
    }
  }
}
