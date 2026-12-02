import { useRef, useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, FileInput, Progress, Row } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function UploadForm() {
  const add = useMutation(api.documents.add);
  const discard = useMutation(api.documents.discard);
  const [percent, setPercent] = useState<number>();
  const abort = useRef<AbortController>(null);

  // Отказ действия или мутации поле покажет своим текстом и предложит повторить загрузку
  const upload = async ([file]: File[]) => {
    if (!file) return;
    abort.current = new AbortController();
    setPercent(0);
    try {
      const id = await pachca.files.upload(file, {
        createSession: api.documents.createUpload,
        onProgress: setPercent,
        signal: abort.current.signal,
      });
      await add({ title: file.name, file: id }).catch(async (err) => {
        await discard({ file: id }).catch(() => {}); // документ не записан, файл больше не нужен
        throw err;
      });
    } finally {
      setPercent(undefined);
    }
  };

  return (
    <>
      <FileInput label="Документ" accept="image/png,image/jpeg,application/pdf" onFiles={upload} />
      {percent !== undefined && (
        <Row>
          <Progress label="Загружено, %" value={percent} max={100} />
          <Button size="sm" onClick={() => abort.current?.abort()}>
            Отменить
          </Button>
        </Row>
      )}
    </>
  );
}
