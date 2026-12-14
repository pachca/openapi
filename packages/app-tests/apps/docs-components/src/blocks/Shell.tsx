import { Link, Outlet } from "@tanstack/react-router";
import { Button, Menu, NavTabs, Page, toast } from "@pachca/app-react/ui";

/**
 * Каркас приложения: корневой экран роутера. В шапке разделы вкладками и кнопки, ниже экран выбранного раздела.
 * Вкладки и кнопки стоят в одной строке. В сайдбаре Пачки и на телефоне кнопки с `narrowIcon` становятся значками.
 */
export function Shell() {
  return (
    <Page
      tabs={
        <NavTabs
          ariaLabel="Разделы"
          items={[
            { label: "Заявки", render: <Link to="/requests" />, count: 4 },
            { label: "Архив", render: <Link to="/archive" /> },
            { label: "Настройки", render: <Link to="/settings" /> },
          ]}
        />
      }
      actions={
        <>
          {/* Редкие действия в меню, главная кнопка одна и стоит последней */}
          <Menu
            trigger={<Button narrowIcon="ellipsis">Ещё</Button>}
            items={[
              { label: "Выгрузить в файл", icon: "download", onSelect: () => toast("Файл готовится") },
              { label: "Как это работает", icon: "book-open", onSelect: () => toast("Открыли справку") },
            ]}
          />
          <Button variant="primary" narrowIcon="plus" onClick={() => toast("Открыли форму заявки")}>
            Заявка
          </Button>
        </>
      }
    >
      {/* Экран раздела. Свою ширину он задаёт сам: запись, форма и настройки оборачивают себя в <Page width="narrow"> */}
      <Outlet />
    </Page>
  );
}
