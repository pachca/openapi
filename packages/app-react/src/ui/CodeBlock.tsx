import { CopyButton } from "./CopyButton.js";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { LANGS } from "./internal/markdown.js";

export interface CodeBlockProps extends Base<HTMLDivElement> {
  /** Код как есть: переносы строк и отступы сохраняются */
  code: string;
  /** Язык для подписи в шапке: `ts`, `json`, `bash`, `sql`. Раскраски нет, подпись только называет язык. Без языка «Текст» */
  language?: string;
  /** Что это за код, для экранного диктора: «Пример запроса». Блок с прокруткой по клавиатуре нужно назвать */
  label?: string;
}

/** Блок кода: подпись языка, кнопка «Скопировать код», длинные строки прокручиваются вбок. То же, что тройные кавычки в `Markdown`, но для кода, который приложение показывает само: запрос, ответ, настройка. */
export function CodeBlock({ code, language, label = "Код", className, style, id, ref }: CodeBlockProps) {
  return (
    <div ref={ref} id={id} className={cx("pui-md-pre", className)} style={style}>
      <div className="pui-md-pre-head">
        <span className="pui-md-lang">{language ? (LANGS[language.toLowerCase()] ?? language) : "Текст"}</span>
        <CopyButton value={code} size="sm" label="Скопировать код" />
      </div>
      <pre tabIndex={0} aria-label={label}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
