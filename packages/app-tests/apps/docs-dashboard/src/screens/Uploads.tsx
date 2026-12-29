import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, Badge, Button, Empty, List, ListItem, Menu, confirm, plural } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { shown } from "../../shared/csv";
import { useUpload } from "../router";

/** Загруженные файлы: по нажатию открывается сводка файла. Недогруженный видит только его автор, чтобы удалить. */
export function UploadsScreen() {
  const uploadsResult = useQuery(api.uploads.list);
  const uploads = uploadsResult?.isOk() ? uploadsResult.value : undefined;
  const remove = useMutation(api.uploads.remove);
  const navigate = useNavigate();
  const upload = useUpload();

  if (uploadsResult && uploadsResult.isErr()) return <ErrorScreen error={uploadsResult.error} />;
  return (
    <List
      ariaLabel="Импортированные файлы"
      empty={<Empty icon="file-spreadsheet" title="Файлов пока нет" description="Импортируйте задачи из CSV: по ним посчитается сводка." actions={<Button icon="file-input" onClick={upload}>Импортировать файл</Button>} />}
    >
      {uploads?.map((u) => (
        <ListItem
          key={u._id}
          start={<Avatar name={u.name} icon="file-spreadsheet" tone="green" shape="square" />}
          title={u.name}
          badge={!u.ready && <Badge tone="yellow">Импортирован не до конца</Badge>}
          description={[plural(u.rows, "задача", "задачи", "задач"), u.last && `по ${shown(u.last)}`].filter(Boolean).join(" · ")}
          meta={`${u.ownerName} · ${new Date(u._creationTime).toLocaleDateString("ru-RU")}`}
          onClick={u.ready ? () => navigate({ to: "/summary", search: { file: u._id } }) : undefined}
          end={
            u.canRemove && (
              <Menu
                label="Действия с файлом"
                items={[
                  {
                    label: "Удалить",
                    icon: "trash",
                    danger: true,
                    onSelect: async () => {
                      if (await confirm({ title: "Удалить файл?", text: `Сводка по «${u.name}» пропадёт у всех. Сам файл у вас останется.`, confirm: "Удалить", danger: true })) return remove({ upload: u._id });
                    },
                  },
                ]}
              />
            )
          }
        />
      ))}
    </List>
  );
}
