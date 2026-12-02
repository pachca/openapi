// Окна вне одного дерева React (confirm рисуется в своём корне) друг о друге не знают:
// Esc закрывает только верхнее, нижнее притемняется без второго фона, фокус возвращается и через закрытые вместе с ним.

export interface Layer {
  popup: HTMLElement | null;
  backdrop: HTMLElement | null;
}

const stack: Layer[] = [];
const handled = new WeakSet<Event>();
const openers = new WeakMap<Element, Element | null>();

/** Отметить, кто под кем. Звать и когда у окна появились элементы. */
export function syncLayers(): void {
  stack.forEach(({ popup, backdrop }, i) => {
    popup?.toggleAttribute("data-pui-covered", i < stack.length - 1);
    backdrop?.toggleAttribute("data-pui-stacked", i > 0);
  });
}

export function openLayer(layer: Layer): () => void {
  stack.push(layer);
  syncLayers();
  return () => {
    const at = stack.indexOf(layer);
    if (at >= 0) stack.splice(at, 1);
    syncLayers();
  };
}

/** Относится ли событие к этому окну: верхнему на момент события и ещё никем не принятого. */
export function ownsEvent(layer: Layer, event: Event): boolean {
  if (handled.has(event) || (stack.length > 0 && stack[stack.length - 1] !== layer)) return false;
  handled.add(event);
  return true;
}

/** Запомнить, откуда открыто окно. */
export function setOpener(popup: Element, opener: Element | null): void {
  openers.set(popup, opener);
}

/** Куда вернуть фокус: открывший элемент, а если он ушёл вместе со своим окном, то открывший то окно. */
export function returnTarget(opener: Element | null): HTMLElement | null {
  let element = opener;
  for (let depth = 0; element && depth < 10; depth += 1) {
    if (element.isConnected) return element === document.body ? null : (element as HTMLElement);
    const popup: Element | null = element.closest("[data-pui-layer]");
    element = popup ? (openers.get(popup) ?? null) : null;
  }
  return null;
}
