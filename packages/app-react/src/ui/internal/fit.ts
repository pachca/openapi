/** Высота поля по тексту: от `rows` строк до предела из css, дальше прокрутка внутри. */
export function fitHeight(element: HTMLTextAreaElement): void {
  const { scrollTop } = element;
  element.style.height = "auto";
  if (element.scrollHeight > element.clientHeight) element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`;
  element.scrollTop = scrollTop;
}
