const said = new Set<string>();

/** Предупредить автора в консоли браузера: свойство передано так, что компонент его не поймёт. Одно предупреждение один раз. */
export function warnOnce(message: string): void {
  if (said.has(message)) return;
  said.add(message);
  console.warn(`@pachca/app-react/ui: ${message}`);
}
