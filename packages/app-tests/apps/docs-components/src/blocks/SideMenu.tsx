import { useState } from "react";
import { Card, Empty, Person, Select, SettingsRow, Sidebar, Switch, Table, Text } from "@pachca/app-react/ui";

const PEOPLE = [
  { id: 1, name: "Анна Орлова", role: "Администратор" },
  { id: 2, name: "Марат Галеев", role: "Согласующий" },
  { id: 3, name: "Дарья Титова", role: "Сотрудник" },
];

/** Раздел «Общие»: строки настроек в карточке */
function General() {
  const [open, setOpen] = useState(true);
  const [zone, setZone] = useState("msk");
  return (
    <Card title="Общие">
      <SettingsRow title="Приём заявок" description="Сотрудники видят кнопку «Заявка»">
        <Switch label="Приём заявок" checked={open} onChange={setOpen} />
      </SettingsRow>
      <SettingsRow title="Часовой пояс" description="По нему считаются сроки">
        <Select label="Часовой пояс" value={zone} onChange={setZone} options={{ msk: "Москва", kzn: "Казань", nsk: "Новосибирск" }} />
      </SettingsRow>
    </Card>
  );
}

/** Раздел «Сотрудники»: таблица */
function People() {
  return (
    <Table
      ariaLabel="Сотрудники"
      rows={PEOPLE}
      rowKey={(row) => row.id}
      columns={[
        { title: "Сотрудник", cell: (row) => <Person name={row.name} /> },
        { title: "Роль", cell: (row) => row.role },
      ]}
    />
  );
}

/**
 * Разделы в боковом меню: настройки, администрирование, справочник. Берите его вместо вкладок, когда разделов больше пяти
 * или их делят на группы. Экран выбранного раздела стоит справа, в `children`. В сайдбаре Пачки и на телефоне меню
 * становится кнопкой с названием текущего раздела над экраном.
 */
export function SideMenu() {
  const [section, setSection] = useState("general");
  return (
    <Sidebar
      ariaLabel="Настройки"
      value={section}
      onChange={setSection}
      header={<Text strong>Настройки</Text>}
      items={[
        { value: "general", label: "Общие", icon: "settings" },
        { value: "notifications", label: "Уведомления", icon: "bell" },
        {
          title: "Доступ",
          items: [
            { value: "people", label: "Сотрудники", icon: "users", count: PEOPLE.length },
            { value: "roles", label: "Роли и права", icon: "key-round" },
          ],
        },
        {
          title: "Справочники",
          collapsible: true,
          items: [
            { value: "categories", label: "Категории", icon: "tag" },
            { value: "vendors", label: "Поставщики", icon: "building-2" },
          ],
        },
      ]}
    >
      {section === "general" ? <General /> : section === "people" ? <People /> : <Empty icon="settings" title="Раздел пока пуст" description="Здесь появятся его настройки" />}
    </Sidebar>
  );
}
