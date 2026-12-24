import { createRoot } from "react-dom/client";
import { Page } from "@pachca/app-react/ui";
import { Boundary } from "./Boundary";
import { Letter } from "./Letter";
import { Invoices } from "./Invoices";
import { Queue } from "./Queue";
import { Reminder } from "./Reminder";
import { Report } from "./Report";
import { Schedules } from "./Schedules";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <Page width="narrow">
    <Letter />
    <Invoices />
    <Reminder />
    <Report />
    <Boundary>
      <Schedules />
    </Boundary>
    <Boundary>
      <Queue />
    </Boundary>
  </Page>
);
