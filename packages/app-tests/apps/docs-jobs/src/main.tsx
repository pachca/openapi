import { createRoot } from "react-dom/client";
import { Page } from "@pachca/app-react/ui";
import { Boundary } from "./Boundary";
import { Letter } from "./Letter";
import { Invoices } from "./Invoices";
import { MySchedules } from "./MySchedules";
import { Queue } from "./Queue";
import { Reminder } from "./Reminder";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <Page width="narrow">
    <Letter />
    <Invoices />
    <Reminder />
    <MySchedules />
    <Boundary>
      <Queue />
    </Boundary>
  </Page>
);
