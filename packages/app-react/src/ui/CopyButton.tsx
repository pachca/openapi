import { useContext, useEffect, useRef, useState, type MouseEvent } from "react";
import { Button } from "./Button.js";
import { Icon } from "./Icon.js";
import type { Base } from "./internal/base.js";
import { runReported } from "./internal/busy.js";
import { copyText } from "./internal/clipboard.js";
import { cx } from "./internal/cx.js";
import { TipContext, useTip } from "./internal/tip.js";
import { toast } from "./toast.js";

export interface CopyButtonProps extends Base<HTMLButtonElement> {
  /** Что скопировать */
  value: string;
  /** Подпись: подсказка у значка, текст у кнопки. @default "Скопировать" */
  label?: string;
  /** `icon` значок в строке: скопировав, на пару секунд меняется на зелёную галочку и показывает уведомление `copiedLabel`. `button` кнопка с подписью: на пару секунд сама меняет её на `copiedLabel` с зелёной галочкой. @default "icon" */
  variant?: "icon" | "button";
  /** `sm` для плотных строк и блока кода. @default "md" */
  size?: "md" | "sm";
  /** Во всю ширину, только для `variant="button"`: ссылка-приглашение под описанием в карточке или окне */
  wide?: boolean;
  /** Видна, но не нажимается: копировать пока нечего */
  disabled?: boolean;
  /** Что сказать после копирования: текст уведомления у значка, подпись кнопки на пару секунд. Как в Пачке, называйте скопированное: «Ссылка скопирована», «Токен скопирован». @default "Скопировано" */
  copiedLabel?: string;
  /** Скопировали: например, отметить, что ссылку уже раздали. Может вернуть промис, отказ покажет уведомление */
  onCopy?: () => unknown;
}

/** Кнопка «Скопировать». Значок после нажатия на пару секунд становится галочкой и показывает уведомление `copiedLabel`, по умолчанию «Скопировано»; кнопка с подписью на пару секунд сама говорит его вместо подписи. */
export function CopyButton({ value, label = "Скопировать", variant = "icon", size = "md", wide = false, disabled, copiedLabel = "Скопировано", onCopy, className, style, id, ref }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Пока идёт копирование, фокус уходит во временное поле и возвращается: подсказку это не трогает
  const copying = useRef(false);
  const inTooltip = useContext(TipContext);
  const [tip, hint] = useTip(inTooltip || variant === "button" ? null : label, false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = (event: MouseEvent<HTMLButtonElement>) => {
    copying.current = true;
    const done = copyText(value, event.currentTarget);
    copying.current = false;
    done.then(
      () => {
        clearTimeout(timer.current);
        setCopied(true);
        timer.current = setTimeout(() => setCopied(false), variant === "button" ? 2500 : 2000);
        if (variant === "icon") toast(copiedLabel, { tone: "success" });
        if (onCopy) runReported(onCopy);
      },
      () => toast("Не удалось скопировать", { tone: "error" })
    );
  };

  if (variant === "button") {
    return (
      <>
        <Button ref={ref} id={id} style={style} className={cx("pui-copy", className)} size={size} wide={wide} icon={copied ? "check" : "copy"} disabled={disabled} onClick={copy} data-copied={copied || undefined}>
          {copied ? copiedLabel : label}
        </Button>
        <span className="pui-hidden" role="status">
          {copied ? copiedLabel : ""}
        </span>
      </>
    );
  }
  return (
    <>
      <button
        ref={ref}
        id={id}
        style={style}
        type="button"
        className={cx("pui-icon-button", `pui-icon-button-${size}`, "pui-copy", className)}
        aria-label={label}
        disabled={disabled}
        data-copied={copied || undefined}
        onClick={copy}
        onPointerOver={tip.onPointerOver}
        onPointerOut={tip.onPointerOut}
        onFocus={(event) => copying.current || tip.onFocus(event)}
        onBlur={() => copying.current || tip.onBlur()}
      >
        <span className="pui-button-label">
          <Icon name={copied ? "check" : "copy"} size={20} />
        </span>
      </button>
      {hint}
    </>
  );
}
