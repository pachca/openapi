import { createRoot } from "react-dom/client";
import { Boundary } from "./Boundary";
import { Letter } from "./Letter";
import { Invoices } from "./Invoices";
import { Queue } from "./Queue";
import { Reminder } from "./Reminder";

createRoot(document.getElementById("root")!).render(
  <main>
    <Letter />
    <Invoices />
    <Reminder />
    <Boundary>
      <Queue />
    </Boundary>
  </main>
);
