import { useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Heading } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Title({ id }: { id?: Id<"requests"> }) {
  const requestResult = useQuery(api.requests.get, id ? { id } : "skip");
  if (requestResult && requestResult.isErr()) return <ErrorScreen error={requestResult.error} />;
  const request = requestResult?.value;
  return <Heading>{request?.title}</Heading>;
}
