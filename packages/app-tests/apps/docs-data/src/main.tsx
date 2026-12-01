import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { ImportTasks } from "./ImportTasks";
import { TaskList } from "./TaskList";

function App() {
  const projects = useQuery(api.projects.list);
  if (projects === undefined) return <p>Загрузка…</p>;
  return projects.map((project) => (
    <section key={project._id}>
      <h1>{project.title}</h1>
      <TaskList project={project._id} />
      <ImportTasks project={project._id} />
    </section>
  ));
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
