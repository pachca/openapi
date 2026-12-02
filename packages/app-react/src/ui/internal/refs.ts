import { useCallback, useRef, type Ref, type RefObject } from "react";

/** Своя ссылка на элемент и ссылка автора на тот же элемент. */
export function useOwnRef<E extends Element>(outer: Ref<E> | undefined): [RefObject<E | null>, (element: E | null) => void] {
  const own = useRef<E>(null);
  const attach = useCallback(
    (element: E | null) => {
      own.current = element;
      if (typeof outer === "function") outer(element);
      else if (outer) outer.current = element;
    },
    [outer]
  );
  return [own, attach];
}
