import { useMutation } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function AddButton({ title, onError }: { title: string; onError: (text: string) => void }) {
  const add = useMutation(api.requests.add).withOptimisticUpdate((store, args) => {
    const list = store.getQuery(api.requests.list, {});
    if (!list) return; // список сейчас не на экране
    const draft = { _id: -Date.now() as Id<"requests">, _creationTime: Date.now(), title: args.title, done: false, owner: "" };
    store.setQuery(api.requests.list, {}, [draft, ...list]);
  });
  return <button onClick={() => add({ title }).catch((e) => onError(errorText(e)))}>{title}</button>;
}
