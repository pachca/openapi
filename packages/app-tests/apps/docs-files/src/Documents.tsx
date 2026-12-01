import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { api } from "../_generated/api";
import { download, exportTitles } from "./download";
import { UploadForm, uploadErrorText } from "./UploadForm";

export function Documents() {
  const documents = useQuery(api.documents.list);
  const remove = useMutation(api.documents.remove);
  const [error, setError] = useState("");
  const run = (work: Promise<unknown>) => {
    setError("");
    work.catch((e) => setError(uploadErrorText(e)));
  };

  if (documents === undefined) return <p>Загрузка…</p>;
  return (
    <main>
      <UploadForm />
      <button onClick={() => run(exportTitles(documents.map((d) => d.title)))}>Список в CSV</button>
      {error && <p>{error}</p>}
      <ul>
        {documents.map((d) => (
          <li key={d._id}>
            {d.image && <img src={d.image} alt="" width={64} />}
            {d.title}
            <button onClick={() => run(download(d._id))}>Скачать</button>
            <button onClick={() => run(remove({ id: d._id }))}>Удалить</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
