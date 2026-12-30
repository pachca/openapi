import { api } from "../_generated/api";

export async function addDocument(file: File) {
  const idResult = await pachca.files.upload(api.documents.createUpload, file);
  if (idResult.isErr()) return idResult;
  const id = idResult.value;
  return pachca.mutation(api.documents.add, { title: file.name, file: id });
}
