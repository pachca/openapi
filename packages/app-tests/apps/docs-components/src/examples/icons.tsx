import { Icon, Row } from "@pachca/app-react/ui";

export function IconExample() {
  return (
    <Row gap={16}>
      <Icon name="calendar" size={24} />
      <Icon name="users" size={24} />
      <Icon name="message-circle" size={24} />
      <Icon name="chart-column" size={24} />
      <Icon name="settings" size={24} />
      <Row gap={4}>
        <Icon name="paperclip" size={16} /> договор.pdf
      </Row>
    </Row>
  );
}
