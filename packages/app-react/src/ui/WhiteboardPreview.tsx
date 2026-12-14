import type { ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { WB_NOTE, WB_STAMP, WB_TEXT_SIZES, boundsOf, byOrder, lineEnds, linePoints, parsePoints, pathOf, tableCells, unionOf, type WhiteboardItem } from "./internal/wbModel.js";

export interface WhiteboardPreviewProps extends Base<SVGSVGElement> {
  /** Элементы доски, те же, что у `Whiteboard` */
  items: readonly WhiteboardItem[];
  /** Что на картинке, для программ чтения с экрана. Без подписи миниатюра считается украшением */
  ariaLabel?: string;
}

/**
 * Миниатюра доски: вся доска целиком в рамке 16:10, без текста стикеров. Для карточки доски в списке и для выбора шаблона.
 * Нажать на неё нельзя: положите её в `Card` или `ListItem` с переходом.
 */
export function WhiteboardPreview({ items, ariaLabel: label, className, style, id, ref }: WhiteboardPreviewProps) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const box = unionOf(items, byId) ?? { x: 0, y: 0, w: 480, h: 300 };
  const pad = Math.max(box.w, box.h) * 0.06 + 12;
  // Рамка 16:10: доска встаёт в середину, пустые поля добавляются по короткой стороне
  let [w, h] = [box.w + pad * 2, box.h + pad * 2];
  if (w / h > 1.6) h = w / 1.6;
  else w = h * 1.6;
  const [x, y] = [box.x + box.w / 2 - w / 2, box.y + box.h / 2 - h / 2];
  return (
    <svg ref={ref} id={id} className={cx("pui-wb-preview", className)} style={style} viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {[...items].sort(byOrder).map((item) => {
        const tone = `pui-wb-${item.tone ?? (item.type === "note" ? "yellow" : "gray")}`;
        const rect = boundsOf(item, byId);
        let shape: ReactNode;
        if (item.type === "line") {
          shape = <path className={cx("pui-wb-preview-line", tone)} d={`M${linePoints(lineEnds(item, byId)).map(([px, py]) => `${px} ${py}`).join("L")}`} />;
        } else if (item.type === "draw") shape = <path className={cx("pui-wb-preview-line", tone)} d={pathOf(parsePoints(item.points))} transform={`translate(${item.x} ${item.y})`} />;
        else if (item.type === "stamp") shape = <circle className="pui-wb-preview-stamp" cx={item.x + WB_STAMP / 2} cy={item.y + WB_STAMP / 2} r={WB_STAMP / 2} />;
        else if (item.type === "section") shape = <rect className={cx("pui-wb-preview-section", tone)} x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx="12" />;
        else if (item.type === "text") {
          // Надпись полоской: высота от размера букв, длина от длины текста
          const size = WB_TEXT_SIZES[item.size ?? "m"];
          shape = <rect className={cx("pui-wb-preview-text", tone)} x={item.x} y={item.y + size * 0.3} width={Math.min(rect.w, Math.max(size * 2, (item.text ?? "").split("\n")[0]!.length * size * 0.56))} height={size * 0.7} rx={size * 0.2} />;
        } else if (item.type === "table") {
          // Таблица рамкой с линиями строк и столбцов, шапка темнее
          const cells = tableCells(item.text);
          const [rows, cols] = [cells.length, cells[0]!.length];
          const lines = [...Array.from({ length: rows - 1 }, (_, i) => `M${rect.x} ${rect.y + ((i + 1) * rect.h) / rows}h${rect.w}`), ...Array.from({ length: cols - 1 }, (_, i) => `M${rect.x + ((i + 1) * rect.w) / cols} ${rect.y}v${rect.h}`)];
          shape = (
            <>
              <rect className="pui-wb-preview-table" x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx="4" />
              <rect className={cx("pui-wb-preview-head", tone)} x={rect.x} y={rect.y} width={rect.w} height={rect.h / rows} />
              <path className="pui-wb-preview-rule" d={lines.join("")} />
            </>
          );
        } else if (item.type === "image") shape = <rect className="pui-wb-preview-image" x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx="4" />;
        else if (item.type === "shape" && (item.shape === "ellipse" || item.shape === "round")) shape = <rect className={cx("pui-wb-preview-shape", tone)} x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={item.shape === "ellipse" ? rect.w / 2 : rect.h / 2} ry={rect.h / 2} />;
        else if (item.type === "shape" && (item.shape === "diamond" || item.shape === "triangle")) {
          const [cx2, cy2, r, b] = [rect.x + rect.w / 2, rect.y + rect.h / 2, rect.x + rect.w, rect.y + rect.h];
          shape = <polygon className={cx("pui-wb-preview-shape", tone)} points={item.shape === "diamond" ? `${cx2},${rect.y} ${r},${cy2} ${cx2},${b} ${rect.x},${cy2}` : `${cx2},${rect.y} ${r},${b} ${rect.x},${b}`} />;
        } else shape = <rect className={cx(item.type === "note" ? "pui-wb-preview-note" : "pui-wb-preview-shape", tone)} x={rect.x} y={rect.y} width={item.w ?? WB_NOTE} height={item.h ?? WB_NOTE} rx="4" />;
        return <g key={item.id}>{shape}</g>;
      })}
    </svg>
  );
}
