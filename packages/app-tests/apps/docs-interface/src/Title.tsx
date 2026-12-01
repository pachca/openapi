import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";

export function Title({ id }: { id?: Id<"requests"> }) {
  const request = useQuery(api.requests.get, id ? { id } : "skip");
  return <h2>{request?.title}</h2>;
}
