import { useEffect } from "react";
import { Button } from "./Button.js";
import { ownText, retryHelps } from "./errorText.js";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { reportOwn } from "./internal/logError.js";

export interface ErrorScreenProps extends Base<HTMLDivElement> {
  /** Ошибка, как её отдал роутер или Error Boundary */
  error: unknown;
  /** Что сделает кнопка «Попробовать снова»: у роутера это `reset`. Без него кнопки нет. При отказе `AppError` со статусом 4xx кнопки тоже нет: повтор даст тот же ответ */
  onRetry?: () => unknown;
}

/** Экран вместо того, который не смог открыться: для `defaultErrorComponent` роутера. Отказ функции показан своим текстом, сбой общей фразой. */
export function ErrorScreen({ error, onRetry, className, style, id, ref }: ErrorScreenProps) {
  // Ошибку отрисовки React поймал и записал только в консоль
  useEffect(() => void reportOwn(error), [error]);
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-error-screen", className)} role="alert">
      <Icon name="meh" size={28} className="pui-error-screen-icon" />
      <div className="pui-error-screen-text">
        <h2>Что-то пошло не так</h2>
        <p>{ownText(error) ?? "Откройте приложение заново или попробуйте позже"}</p>
      </div>
      {onRetry && retryHelps(error) && (
        <Button icon="rotate-cw" onClick={() => onRetry()}>
          Попробовать снова
        </Button>
      )}
    </div>
  );
}
