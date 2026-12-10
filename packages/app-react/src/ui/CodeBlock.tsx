import type { Base } from "./internal/base.js";
import { CodeFrame } from "./internal/code.js";

export interface CodeBlockProps extends Base<HTMLDivElement> {
  /** Код как есть: переносы строк и отступы сохраняются */
  code: string;
  /** Язык для подписи в шапке: `ts`, `json`, `bash`, `sql`. Раскраски нет, подпись только называет язык. Без языка «Текст» */
  language?: string;
  /** Что это за код, для экранного диктора: «Пример запроса». Блок с прокруткой по клавиатуре нужно назвать */
  label?: string;
}

/** Блок кода, как в сообщениях Пачки: подпись языка, кнопки «Переносить строки» и «Скопировать код». Длинные строки сначала прокручиваются вбок, кнопка переносит их сразу во всех блоках кода и запоминает выбор. То же, что тройные кавычки в `Markdown`, но для кода, который приложение показывает само: запрос, ответ, настройка. */
export function CodeBlock({ code, language, label = "Код", className, style, id, ref }: CodeBlockProps) {
  return <CodeFrame code={code} language={language} label={label} className={className} style={style} id={id} ref={ref} />;
}
