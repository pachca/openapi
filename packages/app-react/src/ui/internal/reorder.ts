import { createContext, use } from "react";

/** Ручка строки списка с `onReorder`: её место и как её тянут. Даёт `List`, читает `ListItem`. */
export interface ReorderRow {
  /** Место строки сейчас, с нуля */
  index: number;
  /** Сколько строк */
  count: number;
  /** Эту строку сейчас тянут */
  dragged: boolean;
  disabled: boolean;
  grip: {
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  };
}

export const ReorderContext = createContext<ReorderRow | null>(null);
export const useReorderRow = () => use(ReorderContext);
