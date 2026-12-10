import { createRoot } from "react-dom/client";
import { Contacts } from "./Contacts";
import { Tracker } from "./Tracker";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <>
    <Contacts />
    <Tracker />
  </>
);
