import { useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Button } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function AddButton({ title }: { title: string }) {
  const add = useMutation(api.requests.add).withOptimisticUpdate((store, args) => {
    const list = store.getQuery(api.requests.list, {});
    if (!list) return; // список сейчас не на экране
    const draft = { _id: -Date.now() as Id<"requests">, _creationTime: Date.now(), title: args.title, done: false, owner: "" };
    store.setQuery(api.requests.list, {}, [draft, ...list]);
  });
  // При отказе подмена снимется, а кнопка покажет уведомление с текстом отказа
  return <Button onClick={() => add({ title })}>{title}</Button>;
}
