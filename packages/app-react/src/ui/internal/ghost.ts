const CURVE = "cubic-bezier(0.2, 0, 0, 1)";

/**
 * Окно открыто, пока смонтировано, поэтому закрытие его сразу убирает. Чтобы оно гасло, как в вебе,
 * на 150 мс на его месте остаётся снимок: без событий, без имён и невидимый для диктора.
 */
export function leaveGhost(popup: HTMLElement, backdrop: HTMLElement | null): void {
  if (getComputedStyle(popup).position !== "fixed") return; // стили не подключены: тесты без браузера
  const scrolled = [...popup.querySelectorAll("*")].map((el) => el.scrollTop);
  queueMicrotask(() => {
    if (popup.isConnected || typeof popup.animate !== "function") return;
    const ghost = document.createElement("div");
    ghost.className = "pui-dialog-ghost";
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    const copy = popup.cloneNode(true) as HTMLElement;
    const inner = [...copy.querySelectorAll("*")];
    copy.removeAttribute("role");
    for (const el of [copy, ...inner]) {
      for (const name of ["id", "name", "for", "role", "data-pui-layer"]) el.removeAttribute(name);
    }
    if (backdrop) ghost.append(backdrop.cloneNode(true));
    ghost.append(copy);
    for (const el of copy.querySelectorAll("iframe, video, audio")) el.remove();
    document.body.prepend(ghost);
    inner.forEach((el, i) => void (el.scrollTop = scrolled[i] ?? 0));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ghost.firstElementChild!.animate({ opacity: 0 }, { duration: 150, easing: "cubic-bezier(0, 0, 0.2, 1)", fill: "forwards" });
    const done = copy.animate(still ? { opacity: 0 } : { opacity: 0, scale: 0.98 }, { duration: 150, easing: CURVE, fill: "forwards" });
    done.onfinish = done.oncancel = () => ghost.remove();
    setTimeout(() => ghost.remove(), 400);
  });
}
