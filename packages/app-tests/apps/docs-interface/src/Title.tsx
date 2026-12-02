import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { Heading } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Title({ id }: { id?: Id<"requests"> }) {
  const request = useQuery(api.requests.get, id ? { id } : "skip");
  return <Heading>{request?.title}</Heading>;
}
