import { useSyncExternalStore, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

let root: Root | undefined;
const parts = new Map<string, () => ReactNode>();
const listeners = new Set<() => void>();
let version = 0;

function Parts() {
  useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => version
  );
  return <>{[...parts].map(([name, Part]) => <Part key={name} />)}</>;
}

/** Место для уведомлений и окна подтверждения: одно на страницу, создаётся при первом обращении, провайдер не нужен. */
export function mountPart(name: string, part: () => ReactNode): void {
  if (parts.has(name)) return;
  parts.set(name, part);
  version += 1;
  if (!root) {
    const place = document.createElement("div");
    place.className = "pui-host";
    document.body.append(place);
    root = createRoot(place);
    root.render(<Parts />);
  } else for (const listener of listeners) listener();
}
