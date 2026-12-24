import { createRoot } from "react-dom/client";
import { Page } from "@pachca/app-react/ui";
import { Assistant } from "./Assistant";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <Page title="Помощник" width="narrow">
    <Assistant />
  </Page>
);
