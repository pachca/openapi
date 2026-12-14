// Общее у окна и панели справа: слой поверх экрана, закрытие, исчезновение после ухода из разметки и нажатие мимо.
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import type { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { runReported } from "./busy.js";
import { leaveGhost } from "./ghost.js";
import { openLayer, ownsEvent, setOpener, syncLayers, type Layer } from "./layers.js";
import { isTouch } from "./touch.js";

export function useOverlay(onClose: () => unknown, ref: Ref<HTMLDivElement> | undefined, motion: "fade" | "slide" | "rise" | "image") {
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const [layer] = useState<Layer>(() => ({ popup: null, backdrop: null }));
  const mounted = useRef(false);
  const overPopup = useRef(false);
  const latest = useRef(onClose);
  useLayoutEffect(() => {
    latest.current = onClose;
  });

  useLayoutEffect(() => openLayer(layer), [layer]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // Окно во весь экран (уже 720 px) уезжает вправо за 250 мс, как появилось
      const full = motion === "fade" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 719.98px)").matches;
      // Просмотр картинок гаснет на месте в окне любой ширины
      // Нижняя панель в широком окне стоит как окно и гаснет на месте, вниз уезжает только в узком
      const wide = motion === "rise" && typeof window.matchMedia === "function" && window.matchMedia("(min-width: 720px)").matches;
      if (layer.popup) leaveGhost(layer.popup, layer.backdrop, full ? "slide" : motion === "image" || wide ? "fade" : motion, full ? 250 : undefined);
    };
  }, [layer, motion]);

  // Нажатие мимо открытого внутри меню или списка закрывает их, а не окно с набранным
  useLayoutEffect(() => {
    const onPress = () => {
      const portal = layer.popup?.closest("[data-base-ui-portal]");
      overPopup.current = Boolean(portal?.querySelector(":scope [data-base-ui-portal] :is([data-open], [data-ending-style])"));
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, [layer]);

  const handle = useMemo(
    () => ({
      close: () => {
        if (mounted.current) runReported(() => latest.current());
      },
      footer,
    }),
    [footer]
  );

  // Одни и те же функции между отрисовками: иначе base-ui считает, что окно пересоздано
  const setPopup = useCallback(
    (node: HTMLDivElement | null) => {
      layer.popup = node;
      if (node) setOpener(node, opener);
      syncLayers();
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [layer, opener, ref]
  );
  const setBackdrop = useCallback(
    (node: HTMLDivElement | null) => {
      layer.backdrop = node;
      syncLayers();
    },
    [layer]
  );

  const onOpenChange = (open: boolean, details: BaseDialog.Root.ChangeEventDetails) => {
    if (open) return;
    if (details.reason === "escape-key" && !ownsEvent(layer, details.event)) return details.cancel();
    if (details.reason === "outside-press" && overPopup.current) return details.cancel();
    // На телефоне касанием мимо прячут клавиатуру: окно с формой от него не закрывается
    if (details.reason === "outside-press" && isTouch() && layer.popup?.querySelector("form")) return details.cancel();
    handle.close();
  };

  return { opener, layer, footer, setFooter, handle, setPopup, setBackdrop, onOpenChange };
}
