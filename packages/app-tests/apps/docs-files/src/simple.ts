import { api } from "../_generated/api";

export async function addDocument(file: File) {
  const id = await pachca.files.upload(api.documents.createUpload, file);
  return pachca.mutation(api.documents.add, { title: file.name, file: id });
}
