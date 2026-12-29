import { useMutation, useQuery } from "@pachca/app-react";
import type { Id } from "@pachca/app-sdk";
import { ErrorScreen, Avatar, Button, confirm, IconButton, List, ListItem, Page, Row } from "@pachca/app-react/ui";
import { api } from "../_generated/api";
import { download, exportTitles } from "./download";
import { UploadForm } from "./UploadForm";

export function Documents() {
  const documentsResult = useQuery(api.documents.list);
  const documents = documentsResult?.isOk() ? documentsResult.value : undefined;
  const remove = useMutation(api.documents.remove);

  if (documentsResult && documentsResult.isErr()) return <ErrorScreen error={documentsResult.error} />;
  const drop = async (id: Id<"documents">, title: string) => {
    if (!(await confirm({ title: "Удаление документа", text: `«${title}» пропадёт у всех.`, confirm: "Удалить", danger: true }))) return;
    return remove({ id });
  };

  return (
    <Page width="narrow" actions={<Button icon="download" onClick={() => exportTitles(documents?.map((d) => d.title) ?? [])}>Список в CSV</Button>}>
      <UploadForm />
      <List ariaLabel="Документы" empty="Документов пока нет">
        {documents?.map((d) => (
          <ListItem
            key={d._id}
            title={d.title}
            start={<Avatar name={d.title} src={d.image} shape="square" decorative />}
            end={
              <Row gap={4}>
                <IconButton icon="download" label="Скачать" onClick={() => download(d._id)} />
                <IconButton icon="trash" label="Удалить" danger onClick={() => drop(d._id, d.title)} />
              </Row>
            }
          />
        ))}
      </List>
    </Page>
  );
}
