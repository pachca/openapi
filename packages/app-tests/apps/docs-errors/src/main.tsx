import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Stack, Text } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { BookButton } from "./BookButton";
import { Tell } from "./Tell";
import "./styles.css";

function App() {
  const bookingsResult = useQuery(api.bookings.list, { room: "Байкал" });
  if (bookingsResult && bookingsResult.isErr()) return <ErrorScreen error={bookingsResult.error} />;
  const bookings = bookingsResult?.value;
  return (
    <Stack>
      <Text>Занято: {bookings?.length ?? "…"}</Text>
      <BookButton room="Байкал" slot="10:00" />
      {bookings?.filter((b) => b.mine).map((b) => <Tell key={b.id} id={b.id} />)}
    </Stack>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
