import { useState } from "react";
import { Button, Row } from "@pachca/app-react/ui";
import { copyText } from "./copyText";

export function Links({ chatId, email }: { chatId: number; email: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Row>
      <a href={`https://app.pachca.com/chats/${chatId}`}>Чат по заявке</a>
      <a href="https://example.com/catalog">Каталог поставщика</a>
      <Button size="sm" icon="copy" onClick={() => setCopied(copyText(email))}>
        {copied ? "Скопировано" : email}
      </Button>
    </Row>
  );
}
