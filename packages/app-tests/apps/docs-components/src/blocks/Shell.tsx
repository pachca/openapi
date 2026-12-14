import { Link, Outlet } from "@tanstack/react-router";
import { Button, Menu, NavTab, NavTabs, Page, toast } from "@pachca/app-react/ui";

/**
 * Каркас приложения: корневой экран роутера. В шапке разделы вкладками и кнопки, ниже экран выбранного раздела.
 * Вкладки и кнопки стоят в одной строке. В сайдбаре Пачки и на телефоне кнопки с `compactIcon` становятся значками.
 */
export function Shell() {
  return (
    <Page
      tabs={
        <NavTabs label="Разделы">
          <NavTab render={<Link to="/requests" />} count={4}>
            Заявки
          </NavTab>
          <NavTab render={<Link to="/archive" />}>Архив</NavTab>
          <NavTab render={<Link to="/settings" />}>Настройки</NavTab>
        </NavTabs>
      }
      actions={
        <>
          {/* Редкие действия в меню, главная кнопка одна и стоит последней */}
          <Menu
            trigger={<Button compactIcon="ellipsis">Ещё</Button>}
            items={[
              { label: "Выгрузить в файл", icon: "download", onSelect: () => toast("Файл готовится") },
              { label: "Как это работает", icon: "book-open", onSelect: () => toast("Открыли справку") },
            ]}
          />
          <Button variant="primary" compactIcon="plus" onClick={() => toast("Открыли форму заявки")}>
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
