import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";

export async function download(id: Id<"documents">) {
  const urlResult = await pachca.query(api.documents.downloadUrl, { id });
  if (urlResult.isErr()) return urlResult;
  const url = urlResult.value;
  return pachca.download(url);
}

export async function exportTitles(titles: string[]) {
  // Апостроф перед =, +, - и @: иначе Excel примет текст за формулу
  const cell = (text: string) => `"${text.replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
  // \uFEFF в начале: так Excel прочитает кириллицу
  const csv = new Blob(["\uFEFF" + ["Название", ...titles].map(cell).join("\r\n")], { type: "text/csv" });
  return pachca.download(api.documents.createExport, csv, { filename: "Документы.csv" });
}
