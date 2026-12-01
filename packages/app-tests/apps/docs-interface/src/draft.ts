const KEY = "draft:request";

/** Черновик переживает закрытие экрана и новую версию. Браузер может запретить хранение, тогда его просто нет. */
export const draft = {
  read(): string {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  },
  write(text: string): void {
    try {
      if (text) localStorage.setItem(KEY, text);
      else localStorage.removeItem(KEY);
    } catch {
      // хранение запрещено
    }
  },
};
