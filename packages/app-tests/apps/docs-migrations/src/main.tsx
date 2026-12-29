import { ErrorScreen } from "@pachca/app-react/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { MigrationButton } from "./MigrationButton";

function App() {
  const tasksResult = useQuery(api.tasks.list);
  if (tasksResult && tasksResult.isErr()) return <ErrorScreen error={tasksResult.error} />;
  const tasks = tasksResult?.value;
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
