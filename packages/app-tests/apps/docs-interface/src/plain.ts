import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";

// #region read
export async function showTitle(id: Id<"requests">) {
  const request = await pachca.query(api.requests.get, { id });
  document.title = request ? request.title : "Заявки нет";
}
// #endregion

// #region write
export async function create(title: string) {
  try {
    return await pachca.mutation(api.requests.add, { title });
  } catch (e) {
    if (e instanceof pachca.FunctionError && e.code === "empty_title") return null;
    throw e;
  }
}
// #endregion

// #region live
export function watch(list: HTMLUListElement) {
  return pachca.subscribe(
    api.requests.list,
    {},
    (requests) => list.replaceChildren(...requests.map((r) => Object.assign(document.createElement("li"), { textContent: r.title }))),
    { onError: () => list.replaceChildren("Не удалось загрузить заявки") }
  );
}
// #endregion

// #region job
export async function ask(text: string, show: (status: string) => void) {
  const id = await pachca.mutation(api.catalog.ask, { text });
  const stop = pachca.subscribe(api._jobs.get, { id }, (job) => {
    if (!job || job.state === "pending" || job.state === "running") return show("Отправляем…");
    stop();
    if (job.state === "success") show(`Вопрос ${(job.result as { number: string }).number} отправлен`);
    else show(job.error?.message ?? "Отменено");
  });
}
// #endregion
