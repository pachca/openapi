import { useRef, useState, type ChangeEvent } from "react";
import { isFunctionError, useMutation } from "@pachca/app-react";
import { api } from "../_generated/api";
import { errorText } from "./errors";

export function UploadForm() {
  const add = useMutation(api.documents.add);
  const discard = useMutation(api.documents.discard);
  const [percent, setPercent] = useState<number>();
  const [error, setError] = useState("");
  const abort = useRef<AbortController>(null);

  const choose = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    setPercent(0);
    abort.current = new AbortController();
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
    } catch (err) {
      setError(uploadErrorText(err));
    } finally {
      setPercent(undefined);
      input.value = "";
    }
  };

  return (
    <p>
      <input type="file" accept="image/png,image/jpeg,application/pdf" onChange={choose} disabled={percent !== undefined} />
      {percent !== undefined && (
        <>
          {percent}% <button onClick={() => abort.current?.abort()}>Отменить</button>
        </>
      )}
      {error}
    </p>
  );
}

export function uploadErrorText(e: unknown): string {
  if (e instanceof pachca.files.UploadError) {
    return e.code === "aborted" ? "" : "Файл не загрузился. Повторите";
  }
  if (isFunctionError(e) && e.code === "file_too_large") return "Файл слишком большой";
  if (isFunctionError(e) && e.code === "quota_exceeded") return "Место для файлов закончилось";
  return errorText(e); // остальное как на других экранах
}
