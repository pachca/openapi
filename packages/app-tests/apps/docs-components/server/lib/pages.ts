import type { OrderedQuery, PaginationOptions, PaginationResult } from "@pachca/app-sdk/server";

/**
 * Страница списка, который отбирает код, а не индекс: поиск по части названия, любое сочетание фильтров. Читает дальше, пока
 * строк не наберётся на страницу, иначе она вышла бы короткой или пустой. Страницу с endCursor база отдаёт целиком за раз.
 */
export async function filled<D>(list: OrderedQuery<D>, opts: PaginationOptions, fits: (row: D) => boolean): Promise<PaginationResult<D>> {
  let part = await list.paginate(opts);
  const page = part.page.filter(fits);
  while (opts.endCursor === undefined && !part.isDone && page.length < opts.numItems) {
    part = await list.paginate({ ...opts, cursor: part.continueCursor });
    page.push(...part.page.filter(fits));
  }
  return { ...part, page };
}
