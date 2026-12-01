import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { BookButton } from "./BookButton";
import { Tell } from "./Tell";

function App() {
  const bookings = useQuery(api.bookings.list, { room: "Байкал" });
  return (
    <main>
      <p>Занято: {bookings?.length ?? "…"}</p>
      <BookButton room="Байкал" slot="10:00" />
      {bookings?.filter((b) => b.mine).map((b) => <Tell key={b.id} id={b.id} />)}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
