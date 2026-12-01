/** Адрес для <img>, <audio> или <video>. Когда он больше не нужен: URL.revokeObjectURL. */
export async function blobUrl(url: string, contentType: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Файл не открылся, запросите адрес заново");
  return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: contentType }));
}
