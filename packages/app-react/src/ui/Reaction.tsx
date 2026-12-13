import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";

export interface ReactionProps extends Base<HTMLButtonElement> {
  /** Эмодзи: «👍», «🔥» */
  emoji: string;
  /** Сколько человек поставили */
  count: number;
  /** Моя: кнопка залита основным цветом */
  pressed?: boolean;
  /** Подпись для диктора, например «Голос за идею». Число он прочитает следом. Без подписи читает эмодзи */
  label?: string;
  /** Видна, но не нажимается */
  disabled?: boolean;
  /** Поставить или снять. Может вернуть промис: пока он не завершится, второй раз не нажать, отказ покажет уведомление. Кружка ожидания нет: меняйте `count` и `pressed` сразу (`withOptimisticUpdate`) */
  onClick: () => unknown;
}

/** Реакция, как под сообщением в Пачке: эмодзи и число, нажатие ставит и снимает свою. Лайк, голос за идею, «я тоже». */
export function Reaction({ emoji, count, pressed = false, label, disabled, onClick, className, style, id, ref }: ReactionProps) {
  const [busy, run] = useBusy();
  return (
    <button
      ref={ref}
      id={id}
      style={style}
      type="button"
      className={cx("pui-reaction", className)}
      aria-pressed={pressed}
      aria-busy={busy || undefined}
      aria-label={label && `${label}: ${count}`}
      disabled={disabled}
      onClick={() => void run(onClick)}
    >
      <span className="pui-reaction-emoji">{emoji}</span>
      {count}
    </button>
  );
}
