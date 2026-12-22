import { useMutation, useQuery } from "@pachca/app-react";
import { Heading, IconButton, List, ListItem } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Schedules() {
  const schedules = useQuery(api.digest.list);
  const setPaused = useMutation(api.digest.setPaused);
  return (
    <>
      <Heading>Расписания</Heading>
      <List ariaLabel="Расписания" empty="Расписаний нет">
        {schedules?.map((s) => {
          const paused = s.state === "paused";
          return (
            <ListItem
              key={s._id}
              title={s.title}
              description={s.failed && `Последний запуск не удался: ${s.failed}`}
              meta={s.nextRunAt ? new Date(s.nextRunAt).toLocaleString("ru") : "На паузе"}
              end={
                <IconButton
                  icon={paused ? "play" : "pause"}
                  label={paused ? "Возобновить" : "Поставить на паузу"}
                  onClick={() => setPaused({ id: s._id, paused: !paused })}
                />
              }
            />
          );
        })}
      </List>
    </>
  );
}
