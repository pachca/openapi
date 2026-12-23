import { createRoot } from "react-dom/client";
import { Page } from "@pachca/app-react/ui";
import { Digest } from "./Digest";
import { Reviews } from "./Reviews";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <Page title="Помощник команды" width="narrow">
    <Digest />
    <Reviews />
  </Page>
);
