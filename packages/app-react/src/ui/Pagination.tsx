import { Button } from "./Button.js";
import { IconButton } from "./IconButton.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { InlineContext } from "./internal/group.js";
import { cx } from "./internal/cx.js";

export interface PaginationProps extends Base<HTMLElement> {
  /** Имя навигации для экранного диктора. @default "Страницы" */
  ariaLabel?: string;
  /** Текущая страница, счёт с единицы */
  page: number;
  /** Сколько всего страниц. Одна и меньше: ничего не рисуется */
  pages: number;
  /** Выбрали страницу. Промис занимает кнопки, пока идёт запрос, отказ покажет уведомление */
  onPageChange: (page: number) => unknown;
}

const WIDE = 7;

/** Какие номера показать: первая и последняя, окно вокруг текущей, между ними многоточие. @internal */
export function pagesOf(page: number, pages: number): (number | "gap")[] {
  if (pages <= WIDE)
    return Array.from({ length: pages }, (_, index) => index + 1);
  const shown = new Set([1, pages]);
  const start = page <= 3 ? 2 : page >= pages - 2 ? pages - 3 : page - 1;
  const end = page <= 3 ? 4 : page >= pages - 2 ? pages - 1 : page + 1;
  for (let number = start; number <= end; number++) shown.add(number);
  const sorted = [...shown].sort((a, b) => a - b);
  const result: (number | "gap")[] = [];
  sorted.forEach((number, index) => {
    const before = sorted[index - 1];
    if (before !== undefined && number - before > 1)
      result.push(number - before === 2 ? before + 1 : "gap");
    result.push(number);
  });
  return result;
}

/** Страницы длинного списка по номерам: назад, вперёд и номера между ними. В узком месте остаются «назад», «3 из 12» и «вперёд». Другие способы показать длинный список частями: `hasMore` и `onLoadMore` у `List` и `Table` (сами при прокрутке или строкой «Показать ещё»), `LoadMore` после сетки карточек. */
export function Pagination({
  ariaLabel: label = "Страницы",
  page,
  pages,
  onPageChange,
  className,
  style,
  id,
  ref,
}: PaginationProps) {
  const [busy, run] = useBusy();
  if (!(pages > 1)) return null;
  const current = Math.min(Math.max(1, Math.round(page)), pages);
  const go = (next: number) => void run(() => onPageChange(next));
  return (
    <nav
      ref={ref}
      id={id}
      className={cx("pui-pagination", className)}
      style={style}
      aria-label={label}
      aria-busy={busy || undefined}
    >
      <div className="pui-pagination-bar">
        <IconButton
          icon="chevron-left"
          label="Предыдущая страница"
          disabled={current === 1 || busy}
          onClick={() => go(current - 1)}
        />
        <div className="pui-pagination-numbers">
          <InlineContext value={true}>
            {pagesOf(current, pages).map((item, index) =>
              item === "gap" ? (
                <span
                  key={`gap-${index}`}
                  className="pui-pagination-gap"
                  aria-hidden="true"
                >
                  …
                </span>
              ) : (
                <Button
                  key={item}
                  size="sm"
                  variant={item === current ? "secondary" : "ghost"}
                  className="pui-pagination-page"
                  aria-current={item === current ? "page" : undefined}
                  aria-label={`Страница ${item}`}
                  disabled={busy && item !== current}
                  onClick={() => (item === current ? undefined : go(item))}
                >
                  {item}
                </Button>
              ),
            )}
          </InlineContext>
        </div>
        {/* В узком месте номеров нет: текущую страницу называет эта строка, и диктору тоже. В широком она скрыта вместе с display: none */}
        <span className="pui-pagination-status">
          <span className="pui-hidden">Страница </span>
          {current} из {pages}
        </span>
        <IconButton
          icon="chevron-right"
          label="Следующая страница"
          disabled={current === pages || busy}
          onClick={() => go(current + 1)}
        />
      </div>
    </nav>
  );
}
