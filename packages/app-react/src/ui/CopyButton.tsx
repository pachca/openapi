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
  /** `icon` значок в строке, `button` кнопка с подписью. @default "icon" */
  variant?: "icon" | "button";
  /** `sm` для плотных строк и блока кода. @default "md" */
  size?: "md" | "sm";
  /** Видна, но не нажимается: копировать пока нечего */
  disabled?: boolean;
  /** Скопировали: например, отметить, что ссылку уже раздали. Может вернуть промис, отказ покажет уведомление */
  onCopy?: () => unknown;
}

const DONE = "Скопировано";

/** Кнопка «Скопировать»: после нажатия на пару секунд показывает «Скопировано». */
export function CopyButton({ value, label = "Скопировать", variant = "icon", size = "md", disabled, onCopy, className, style, id, ref }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Пока идёт копирование, фокус уходит во временное поле и возвращается: подсказку это не трогает
  const copying = useRef(false);
  const inTooltip = useContext(TipContext);
  const [tip, hint] = useTip(inTooltip || variant === "button" ? null : copied ? DONE : label, false);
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
        if (onCopy) runReported(onCopy);
      },
      () => toast("Не удалось скопировать", { tone: "error" })
    );
  };

  const status = (
    <span className="pui-hidden" role="status">
      {copied ? DONE : ""}
    </span>
  );
  if (variant === "button") {
    return (
      <>
        <Button ref={ref} id={id} style={style} className={cx("pui-copy", className)} size={size} icon={copied ? "check" : "copy"} disabled={disabled} onClick={copy} data-copied={copied || undefined}>
          {copied ? DONE : label}
        </Button>
        {status}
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
      {status}
    </>
  );
}
