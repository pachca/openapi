import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Filter, FilterMulti, List, ListItem, NavTab, NavTabs, Stack, Tabs } from "@pachca/app-react/ui";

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
