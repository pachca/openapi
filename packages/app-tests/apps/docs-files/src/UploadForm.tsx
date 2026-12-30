import { useMutation } from "@pachca/app-react";
import { FileInput, type FileInputProps } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function UploadForm() {
  const add = useMutation(api.documents.add);
  const discard = useMutation(api.documents.discard);

  // Ход загрузки поле покажет в строке файла, крестик отменит её через signal, отказ действия или мутации покажет своим текстом и
  // предложит повторить загрузку
  const save: FileInputProps["onFile"] = async (file, upload) => {
    const idResult = await pachca.files.upload(api.documents.createUpload, file, upload);
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    const added = await add({ title: file.name, file: id });
    if (added.isErr()) await discard({ file: id }).unwrapOr(null); // документ не записан, файл больше не нужен
    return added;
  };

  return <FileInput label="Документ" accept="image/png,image/jpeg,application/pdf" onFile={save} />;
}
