import { useMemo, useRef } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { PLAIN_AFTER, renderMarkdown } from "./internal/markdown.js";
import { warnOnce } from "./internal/warn.js";

export interface MarkdownProps extends Base<HTMLDivElement> {
  /** Текст в Markdown: описание заявки, ответ ИИ, сообщение из Пачки. HTML внутри показывается как текст */
  text: string;
  /** `sm` для описаний в карточках и строках. @default "md" */
  size?: "md" | "sm";
  /** Ник сотрудника, который смотрит: его упоминания подсвечены фиолетовым, как в Пачке */
  me?: string;
  /** Нажатие на упоминание `@ник`: открыть сотрудника. Без него упоминание просто подсвечено */
  onMention?: (nickname: string) => unknown;
}

/** Текст в Markdown так, как его показывает Пачка: жирный, списки, цитаты, код, ссылки и упоминания. Блоки стоят вплотную, как строки сообщения Пачки, а пустая строка в тексте остаётся пустой строкой. Блок кода раскрашен, код в строке копируется нажатием мыши или пальца, как в Пачке: это добавка к выделению, с клавиатуры код выделяют и копируют как обычный текст, а блок кода копирует его кнопка. Безопасен для текста от сотрудников. */
export function Markdown({ text, size = "md", me, onMention, className, style, id, ref }: MarkdownProps) {
  const nick = me?.replace(/^@/, "").toLowerCase() || undefined;
  // Новый обработчик на каждой отрисовке не заставляет разбирать текст заново
  const handler = useRef(onMention);
  handler.current = onMention;
  const clickable = Boolean(onMention);
  const blocks = useMemo(() => {
    if (text.length > PLAIN_AFTER) warnOnce(`Markdown: текст длиннее ${PLAIN_AFTER} символов показан без разметки`);
    return text.trim() === "" ? null : renderMarkdown(text, { me: nick, onMention: clickable ? (nickname) => handler.current?.(nickname) : undefined });
  }, [text, nick, clickable]);
  if (!blocks) return null;
  return (
    <div ref={ref} id={id} style={style} className={cx("pui-md", size === "sm" && "pui-md-sm", className)}>
      {blocks}
    </div>
  );
}
