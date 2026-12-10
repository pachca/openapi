import type { Base } from "./internal/base.js";
import { CodeFrame } from "./internal/code.js";
import { cx } from "./internal/cx.js";

export interface CodeBlockProps extends Base<HTMLDivElement> {
  /** Код как есть: переносы строк и отступы сохраняются */
  code: string;
  /** Язык: `ts`, `json`, `bash`, `sql`, `1c`. Код раскрашен, как в Пачке, а подпись в шапке называет язык. Без языка он угадывается по коду, а не угадался: «Текст». Незнакомый язык подписан как есть, код без раскраски */
  language?: string;
  /** Что это за код, для экранного диктора: «Пример запроса». Блок с прокруткой по клавиатуре нужно назвать */
  label?: string;
}

/** Блок кода, как в сообщениях Пачки: раскраска, подпись языка, кнопки «Переносить строки» и «Скопировать код». Длинные строки сначала прокручиваются вбок, кнопка переносит их сразу во всех блоках кода и запоминает выбор. Блок не выше 500 пикселей, дальше прокрутка внутри; на телефоне во всю высоту. То же, что тройные кавычки в `Markdown`, но для кода, который приложение показывает само: запрос, ответ, настройка. Раскраска как в Пачке, она грузится отдельным файлом при первом блоке кода на экране. */
export function CodeBlock({ code, language, label = "Код", className, style, id, ref }: CodeBlockProps) {
  return <CodeFrame code={code} language={language} label={label} className={cx("pui-code-block", className)} style={style} id={id} ref={ref} />;
}
