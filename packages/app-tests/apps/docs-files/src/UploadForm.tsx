import { useRef, useState } from "react";
import { useMutation } from "@pachca/app-react";
import { Button, FileInput, type FileInputProps } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function UploadForm() {
  const add = useMutation(api.documents.add);
  const discard = useMutation(api.documents.discard);
  const [uploading, setUploading] = useState(false);
  const abort = useRef<AbortController>(null);

  // Ход загрузки поле покажет в строке файла, отказ действия или мутации своим текстом и предложит повторить загрузку
  const upload: FileInputProps["onFiles"] = async ([file], progress) => {
    if (!file) return;
    abort.current = new AbortController();
    setUploading(true);
    try {
      const id = await pachca.files.upload(file, {
        createSession: api.documents.createUpload,
        onProgress: progress(file),
        signal: abort.current.signal,
      });
      await add({ title: file.name, file: id }).catch(async (err) => {
        await discard({ file: id }).catch(() => {}); // документ не записан, файл больше не нужен
        throw err;
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <FileInput label="Документ" accept="image/png,image/jpeg,application/pdf" onFiles={upload} />
      {uploading && (
        <Button size="sm" onClick={() => abort.current?.abort()}>
          Отменить
        </Button>
      )}
    </>
  );
}
