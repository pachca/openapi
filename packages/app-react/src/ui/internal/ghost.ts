const CURVE = "cubic-bezier(0.2, 0, 0, 1)";

/**
 * Окно и панель открыты, пока смонтированы, поэтому закрытие их сразу убирает. Чтобы окно гасло, как в вебе,
 * а панель уезжала вправо, на их месте ненадолго остаётся снимок: без событий, без имён и невидимый для диктора.
 * Окно гаснет за 150 мс вместе с фоном, панель уезжает за 200 мс, окно во весь экран за 250 мс, фон гаснет столько же.
 */
export function leaveGhost(popup: HTMLElement, backdrop: HTMLElement | null, motion: "fade" | "slide" | "rise" = "fade", duration = motion === "fade" ? 150 : 200): void {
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
    for (const el of [copy, ...inner]) {
      for (const name of ["id", "name", "for", "role", "data-pui-layer"]) el.removeAttribute(name);
    }
    for (const el of copy.querySelectorAll("iframe, video, audio")) el.remove();
    const shade = backdrop?.cloneNode(true) as HTMLElement | undefined;
    // Копия держит классы окна, а с ними и анимацию появления: она запустилась бы заново, и панель мигнула бы за краем
    copy.style.animation = "none";
    if (shade) shade.style.animation = "none";
    if (shade) ghost.append(shade);
    ghost.append(copy);
    document.body.prepend(ghost);
    inner.forEach((el, i) => void (el.scrollTop = scrolled[i] ?? 0));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const time = still ? 150 : duration;
    shade?.animate({ opacity: 0 }, { duration: time, easing: motion === "fade" || still ? "cubic-bezier(0, 0, 0.2, 1)" : CURVE, fill: "forwards" });
    const away = still ? { opacity: 0 } : motion === "slide" ? { translate: "100% 0" } : motion === "rise" ? { translate: "0 100%" } : { opacity: 0, scale: 0.98 };
    const done = copy.animate(away, { duration: time, easing: CURVE, fill: "forwards" });
    done.onfinish = done.oncancel = () => ghost.remove();
    setTimeout(() => ghost.remove(), 400);
  });
}
