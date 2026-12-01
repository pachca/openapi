import { useState } from "react";
import { copyText } from "./copyText";

export function Links({ chatId, email }: { chatId: number; email: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <p>
      <a href={`https://app.pachca.com/chats/${chatId}`}>Чат по заявке</a>
      <a href="https://example.com/catalog">Каталог поставщика</a>
      <button onClick={() => setCopied(copyText(email))}>{copied ? "Скопировано" : email}</button>
    </p>
  );
}
