import type { OrderedQuery, PaginationOptions, PaginationResult } from "@pachca/app-sdk/server";

/**
 * Страница списка, который отбирает код, а не индекс: поиск по части названия, любое сочетание фильтров. Читает дальше, пока
 * строк не наберётся на страницу, иначе она вышла бы короткой или пустой.
 */
export async function filled<D>(list: OrderedQuery<D>, opts: PaginationOptions, fits: (row: D) => boolean): Promise<PaginationResult<D>> {
  // Конец этой страницы уже задан, дальше него не читаем. Если пришло только её начало, остальное запросит usePaginatedQuery
  if (opts.endCursor !== undefined) {
    const part = await list.paginate(opts);
    return { ...part, page: part.page.filter(fits) };
  }
  const page: D[] = [];
  let cursor = opts.cursor;
  while (true) {
    let part = await list.paginate({ ...opts, cursor });
    // Подходящих больше, чем осталось до полной страницы: та же часть ещё раз, до первой лишней строки. Иначе длина страницы
    // менялась бы от чужих записей, и показанные строки пропадали бы с экрана
    const extra = part.page.filter(fits)[opts.numItems - page.length];
    if (extra !== undefined) part = await list.paginate({ ...opts, cursor, numItems: part.page.indexOf(extra) });
    page.push(...part.page.filter(fits));
    if (part.isDone || page.length >= opts.numItems) return { ...part, page };
    cursor = part.continueCursor;
  }
}
