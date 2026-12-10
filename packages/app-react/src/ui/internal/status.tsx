// Статус сотрудника после имени, как UserStatus веба (legacy/components/UserStatus.tsx): эмодзи, название и срок в подсказке.
import { useContext } from "react";
import type { PersonStatus } from "../Person.js";
import { statusLineText, statusUntilText } from "./presence.js";
import { TipContext, useTip } from "./tip.js";

/**
 * Эмодзи статуса. Под указателем подсказка: эмодзи с названием, ниже срок, как в вебе. `inline` пишет название и срок рядом
 * словами строки веба («Обед до 18:00», «Отпуск до 12.12»), их видно только без наведения (телефон): подсказки там нет.
 * Внутри `Tooltip` и `PersonCard` своей подсказки нет.
 */
export function StatusEmoji({ status, inline = false }: { status: PersonStatus; inline?: boolean }) {
  const inTip = useContext(TipContext);
  const title = status.title?.trim() || "Без названия";
  const until = status.until ? statusUntilText(status.until) : undefined;
  const content = (
    <span className="pui-status-tip">
      <span>
        <span className="pui-status-tip-emoji">{status.emoji}</span>
        {title}
      </span>
      {until && <span className="pui-status-tip-until">{until}</span>}
    </span>
  );
  const [tip, hint] = useTip(inTip || !status.emoji ? null : content, false);
  if (!status.emoji) return null;
  const line = inline ? statusLineText(status.title, status.until) : undefined;
  return (
    <span className="pui-status">
      <span className="pui-status-emoji" role="img" aria-label={`Статус: ${title}${until ? `, ${until.toLowerCase()}` : ""}`} {...tip}>
        {status.emoji}
      </span>
      {line && (
        <span className="pui-status-text" aria-hidden="true">
          {line}
        </span>
      )}
      {hint}
    </span>
  );
}
