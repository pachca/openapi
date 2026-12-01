import { useEffect, useRef, type ReactNode } from "react";

/** Окно поверх приложения. Закрывается крестиком, клавишей Esc и нажатием мимо. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Браузер ставит фокус на крестик: он в окне первый. В форме начинаем с поля
    dialog.querySelector<HTMLElement>("form input, form textarea, form select")?.focus();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onMouseDown={(e) => e.target === ref.current && ref.current.close()}>
      <div className="sheet">
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon" aria-label="Закрыть" onClick={() => ref.current?.close()}>
            <Icon path="M6 6l12 12M18 6L6 18" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Icon({ path, size = 16 }: { path: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export const PLUS = "M12 5v14M5 12h14";
