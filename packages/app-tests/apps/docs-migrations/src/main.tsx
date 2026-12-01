import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { MigrationButton } from "./MigrationButton";

function App() {
  const tasks = useQuery(api.tasks.list);
  if (tasks === undefined) return <p>Загрузка…</p>;
  return (
    <>
      <MigrationButton />
      <ul>
        {tasks.map((task) => (
          <li key={task._id}>{task.title}</li>
        ))}
      </ul>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
