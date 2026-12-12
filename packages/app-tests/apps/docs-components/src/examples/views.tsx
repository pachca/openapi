import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Accordion,
  Breadcrumb,
  Card,
  Carousel,
  Collapsible,
  Filter,
  FilterMulti,
  Input,
  List,
  ListItem,
  NavTab,
  NavTabs,
  Sidebar,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  useForm,
} from "@pachca/app-react/ui";

export function TabsExample() {
  const [tab, setTab] = useState<"mine" | "waiting" | "done">("mine");
  const titles = { mine: "Монитор 27 дюймов", waiting: "Доступ к аналитике", done: "Пропуск в новый офис" };
  return (
    <Stack>
      <Tabs
        label="Заявки"
        value={tab}
        onChange={setTab}
        items={[
          { value: "mine", label: "Мои" },
          { value: "waiting", label: "Ждут ответа", count: 3 },
          { value: "done", label: "Готовые", count: "50+" },
        ]}
      />
      <List label="Заявки">
        <ListItem title={titles[tab]} description="Отдел продаж" />
      </List>
    </Stack>
  );
}

export function NavTabsExample() {
  return (
    <NavTabs>
      <NavTab render={<Link to="/requests" />}>Заявки</NavTab>
      <NavTab render={<Link to="/archive" />}>Архив</NavTab>
      <NavTab render={<Link to="/settings" />}>Настройки</NavTab>
    </NavTabs>
  );
}

export function BreadcrumbExample() {
  return (
    <Breadcrumb
      items={[
        { label: "Заявки", render: <Link to="/requests" /> },
        { label: "Архив", render: <Link to="/archive" /> },
        { label: "Заявка на мебель" },
      ]}
    />
  );
}

export function NavTabExample() {
  return (
    <NavTabs label="Разделы заявок">
      <NavTab render={<Link to="/requests" />} count={4}>
        Мои заявки
      </NavTab>
      <NavTab render={<Link to="/archive" />} count="50+">
        Завершённые
      </NavTab>
    </NavTabs>
  );
}

export function FilterExample() {
  const [state, setState] = useState<"all" | "new" | "work" | "done">("all");
  return (
    <Filter
      label="Состояние"
      value={state}
      onChange={setState}
      options={[
        { value: "all", label: "Все", count: 23 },
        { value: "new", label: "Новые", count: 4 },
        { value: "work", label: "В работе", count: 7 },
        { value: "done", label: "Готовые", count: 12 },
      ]}
    />
  );
}

export function FilterMultiExample() {
  const [days, setDays] = useState(["mon", "wed", "fri"]);
  return (
    <FilterMulti
      label="Дни недели"
      value={days}
      onChange={setDays}
      options={{ mon: "Пн", tue: "Вт", wed: "Ср", thu: "Чт", fri: "Пт", sat: "Сб", sun: "Вс" }}
    />
  );
}

export function AccordionExample() {
  const [chat, setChat] = useState(true);
  return (
    <Accordion
      defaultOpen={["notify"]}
      items={[
        {
          id: "notify",
          title: "Напоминания",
          icon: "bell",
          meta: chat ? "Включены" : "Выключены",
          children: <Switch label="Писать согласующему в чат" checked={chat} onChange={setChat} />,
        },
        {
          id: "order",
          title: "Кто согласует",
          icon: "list-checks",
          meta: "3 шага",
          children: <Text>Руководитель, бухгалтерия, финансовый директор</Text>,
        },
        {
          id: "access",
          title: "Доступ",
          icon: "lock",
          meta: "Только владелец",
          disabled: true,
          children: null,
        },
      ]}
    />
  );
}

export function CollapsibleExample() {
  const form = useForm({ title: "", note: "" });
  return (
    <Card title="Новая заявка">
      <Stack>
        <Input label="Что нужно" required {...form.field("title")} />
        <Collapsible title="Дополнительно" meta="необязательно">
          <Textarea label="Комментарий для бухгалтерии" {...form.field("note")} />
        </Collapsible>
      </Stack>
    </Card>
  );
}

export function SidebarExample() {
  const names: Record<string, string> = { general: "Общие", people: "Сотрудники", roles: "Роли и права" };
  const [section, setSection] = useState("general");
  const [collapsed, setCollapsed] = useState(false);
  return (
    <Sidebar
      label="Настройки"
      value={section}
      onChange={setSection}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
      header={<Text>Офис в Казани</Text>}
      items={[
        { id: "general", label: "Общие", icon: "settings" },
        {
          title: "Доступ",
          collapsible: true,
          items: [
            { id: "people", label: "Сотрудники", icon: "user", count: 24 },
            { id: "roles", label: "Роли и права", icon: "key-round" },
          ],
        },
      ]}
    >
      <Text>Экран раздела «{names[section]}»</Text>
    </Sidebar>
  );
}

export function CarouselExample() {
  return (
    <Carousel label="Тарифы">
      {["Старт", "Команда", "Бизнес"].map((name, index) => (
        <Card key={name} title={name} description={`${index * 500} ₽ в месяц`}>
          <Text>До {(index + 1) * 25} сотрудников</Text>
        </Card>
      ))}
    </Carousel>
  );
}
