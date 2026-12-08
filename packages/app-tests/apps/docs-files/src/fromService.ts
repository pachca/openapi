import { api } from "../_generated/api";

export async function copyPicture(url: string) {
  const res = await fetch(url); // хост из manifest.browser
  if (!res.ok) throw new Error("Картинка не скачалась");
  const blob = await res.blob();
  return pachca.files.upload(api.documents.createUpload, new File([blob], "picture.png", { type: blob.type }));
}
