import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@pachca/app-react";
import {
  Button,
  Checkbox,
  CopyButton,
  IconButton,
  Kbd,
  Menu,
  Popover,
  Row,
  Text,
  toast,
  Tooltip,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function ButtonExample() {
  const add = useMutation(api.requests.add);
  return (
    <Row>
      <Button variant="primary" icon="plus" onClick={() => add({ title: "Монитор" })}>
        Заявка
      </Button>
      <Button>Отменить</Button>
      <Button variant="danger">Удалить</Button>
      <Button variant="ghost" icon="download">
        Скачать
      </Button>
      <Button size="sm" render={<Link to="/archive" />}>
        Открыть архив
      </Button>
    </Row>
  );
}

export function IconButtonExample() {
  const [starred, setStarred] = useState(true);
  return (
    <Row>
      <IconButton
        icon="star"
        label="В избранное"
        tone={starred ? "primary" : "muted"}
        onClick={() => setStarred(!starred)}
      />
      <IconButton icon="settings" label="Настройки" render={<Link to="/settings" />} />
      <IconButton icon="trash-2" label="Удалить" tone="danger" onClick={() => toast("Заявка удалена")} />
    </Row>
  );
}

export function MenuExample() {
  const [muted, setMuted] = useState(false);
  return (
    <Menu
      trigger={<IconButton icon="ellipsis" label="Действия с заявкой" />}
      items={[
        { label: "Изменить", icon: "pencil", onSelect: () => toast("Открыли заявку") },
        { label: "Без уведомлений", icon: "bell-off", checked: muted, onSelect: () => setMuted(!muted) },
        { label: "Открыть архив", icon: "archive", render: <Link to="/archive" /> },
        "divider",
        { label: "Удалить", icon: "trash-2", tone: "red", onSelect: () => toast("Заявка удалена") },
      ]}
    />
  );
}

export function TooltipExample() {
  return (
    <Tooltip content="Отчёт обновляется каждый час">
      <Button icon="refresh-cw">Обновить</Button>
    </Tooltip>
  );
}

export function PopoverExample() {
  const [mine, setMine] = useState(true);
  const [done, setDone] = useState(false);
  return (
    <Popover title="Что показать" trigger={<Button icon="sliders-horizontal">Вид</Button>}>
      <Checkbox label="Мои заявки" checked={mine} onChange={setMine} />
      <Checkbox label="Завершённые" hint="За последний месяц" checked={done} onChange={setDone} />
    </Popover>
  );
}

export function KbdExample() {
  return (
    <Text tone="muted">
      Нажмите <Kbd>⌘</Kbd> <Kbd>↵</Kbd>, чтобы отправить, или <Kbd>Esc</Kbd>, чтобы закрыть
    </Text>
  );
}

export function CopyButtonExample() {
  const link = "https://example.com/requests/142";
  return (
    <Row>
      <Text as="span">Ссылка на заявку</Text>
      <CopyButton value={link} label="Скопировать ссылку" />
      <CopyButton value={link} variant="button" label="Скопировать ссылку" />
    </Row>
  );
}
