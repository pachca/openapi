import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@pachca/app-react";
import {
  Button,
  ButtonGroup,
  Card,
  Checkbox,
  ContextMenu,
  CopyButton,
  HoverCard,
  IconButton,
  Kbd,
  Menu,
  Notifications,
  Popover,
  Row,
  Stack,
  Text,
  toast,
  Tooltip,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function ButtonExample() {
  const add = useMutation(api.requests.add);
  return (
    <Stack>
      <Row>
        <Button variant="primary" icon="plus" onClick={() => add({ title: "Монитор" })}>
          Заявка
        </Button>
        <Button>Отменить</Button>
        <Button danger>Удалить</Button>
        <Button size="sm" render={<Link to="/archive" />}>
          Открыть архив
        </Button>
      </Row>
      <Button variant="ghost" icon="download">
        Скачать
      </Button>
    </Stack>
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
      <IconButton icon="panel-left" label="Разделы" tone="default" onClick={() => toast("Открыли разделы")} />
      <IconButton icon="x" label="Убрать адрес" size={36} onClick={() => toast("Адрес убран")} />
      <IconButton icon="trash" label="Удалить" danger onClick={() => toast("Заявка удалена")} />
    </Row>
  );
}

export function MenuExample() {
  const [muted, setMuted] = useState(false);
  return (
    <Menu
      label="Действия с заявкой"
      items={[
        { label: "Изменить", icon: "edit", onSelect: () => toast("Открыли заявку") },
        { label: "Без уведомлений", icon: "bell-off", checked: muted, onSelect: () => setMuted(!muted) },
        { label: "Открыть архив", icon: "archive", render: <Link to="/archive" /> },
        "divider",
        { label: "Удалить", icon: "trash", danger: true, onSelect: () => toast("Заявка удалена") },
      ]}
    />
  );
}

export function MenuGroupsExample() {
  const [order, setOrder] = useState("new");
  const [done, setDone] = useState(false);
  const sort = (value: string, label: string) => ({ label, checked: order === value, onSelect: () => setOrder(value) });
  return (
    <Menu
      trigger={<Button icon="arrow-up-down">Вид</Button>}
      items={[
        { group: "Сортировка" },
        sort("new", "Сначала новые"),
        sort("old", "Сначала старые"),
        sort("urgent", "Сначала срочные"),
        "divider",
        { group: "Показывать" },
        { label: "Завершённые", checked: done, onSelect: () => setDone(!done) },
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

export function NotificationsExample() {
  // Что ждёт внимания: последним в шапке, точка значит, что есть новое
  return (
    <Row justify="end">
      <Notifications
        items={[
          { id: 1, icon: "bell", tone: "red", title: "Дежурный не ответил на вызов", text: "Лев Ковалёв: упал сервер оплаты", time: "2 мин", onOpen: () => toast("Открыли вызов") },
          { id: 2, icon: "refresh-cw", tone: "yellow", title: "Просят подменить", text: "Анна Смирнова, дежурство 24 декабря", time: "1 ч", onOpen: () => toast("Открыли просьбу") },
          { id: 3, icon: "calendar", title: "Завтра ваше дежурство", text: "С 10:00 до 19:00", time: "вчера" },
        ]}
      />
    </Row>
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

export function ButtonGroupExample() {
  return (
    <ButtonGroup ariaLabel="Решение по заявке">
      <Button onClick={() => toast("Заявка принята")}>Принять</Button>
      <Button onClick={() => toast("Отправили на доработку")}>На доработку</Button>
      <Button onClick={() => toast("Заявка отклонена")}>Отклонить</Button>
    </ButtonGroup>
  );
}

export function ContextMenuExample() {
  return (
    <ContextMenu
      items={[
        { label: "Открыть", icon: "eye", onSelect: () => toast("Открыли заявку") },
        { label: "Изменить", icon: "edit", onSelect: () => toast("Изменили заявку") },
        "divider",
        { label: "Удалить", icon: "trash", danger: true, onSelect: () => toast("Заявку удалили") },
      ]}
    >
      <Card title="Монитор 27 дюймов" description="Нажмите правой кнопкой, на телефоне долгим нажатием" />
    </ContextMenu>
  );
}

export function HoverCardExample() {
  return (
    <Text>
      Заявка пришла от отдела{" "}
      <HoverCard trigger={<a href="https://pachca.com">продаж</a>}>
        Отдел продаж: 12 сотрудников
        <Text tone="muted">руководитель Дарья Титова</Text>
      </HoverCard>
    </Text>
  );
}
