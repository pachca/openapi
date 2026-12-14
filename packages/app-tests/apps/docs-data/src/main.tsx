import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useQuery } from "@pachca/app-react";
import { Card, Loading, Page } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { Countdown } from "./Countdown";
import { ImportTasks } from "./ImportTasks";
import { TaskList } from "./TaskList";
import "./styles.css";

function App() {
  const projects = useQuery(api.projects.list);
  return (
    <Page width="narrow">
      <Countdown />
      {projects === undefined && <Loading />}
      {projects?.map((project) => (
        <Card key={project._id} title={project.title}>
          <TaskList project={project._id} />
          <ImportTasks project={project._id} />
        </Card>
      ))}
    </Page>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
