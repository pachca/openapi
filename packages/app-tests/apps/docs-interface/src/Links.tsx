import { CopyButton, Row, Text } from "@pachca/app-react/ui";

export function Links({ chatId, email }: { chatId: number; email: string }) {
  return (
    <Row>
      <a href={`https://app.pachca.com/chats/${chatId}`}>Чат по заявке</a>
      <a href="https://example.com/catalog">Каталог поставщика</a>
      <Text as="span">{email}</Text>
      <CopyButton value={email} label="Скопировать почту" />
    </Row>
  );
}
