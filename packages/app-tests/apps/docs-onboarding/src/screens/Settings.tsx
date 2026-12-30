import { Link } from "@tanstack/react-router";
import { useQuery } from "@pachca/app-react";
import { ErrorScreen, Button, Card, Empty, List, ListItem, Page } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { count, duration } from "../../shared/plans";
import { useOpenForm } from "../forms";

/**
 * Настройки HR: шаблоны планов, из них собирается план каждого новичка. Отдельный экран со стрелкой «Назад», открывает его кнопка
 * «Настройки» в шапке, она есть только у HR. Шаблон открывается своим экраном с шагами.
 */
export function SettingsScreen() {
  const accessResult = useQuery(api.newcomers.access);
  const access = accessResult?.isOk() ? accessResult.value : undefined;
  const templatesResult = useQuery(api.templates.list, access?.hr ? {} : "skip");
  const open = useOpenForm();

  if (accessResult && accessResult.isErr()) return <ErrorScreen error={accessResult.error} />;
  if (templatesResult && templatesResult.isErr()) return <ErrorScreen error={templatesResult.error} />;
  const templates = templatesResult?.value;
  return (
    <Page width="narrow" title="Настройки" back={<Link to="/plan" />}>
      {access?.hr === false ? (
        <Empty icon="lock" title="Настройки ведёт HR" />
      ) : (
        <Card
          title="Шаблоны планов"
          description="По шаблону план первых дней получает каждый новичок"
          actions={
            <Button icon="plus" onClick={() => open("template")}>
              Новый шаблон
            </Button>
          }
        >
          <List ariaLabel="Шаблоны планов" empty="Шаблонов пока нет: соберите план первых дней из шагов">
            {templates?.map((t) => (
              <ListItem
                key={t.id}
                title={t.title}
                description={t.steps ? `${count(t.steps, "шаг", "шага", "шагов")}, всего около ${duration(t.minutes)}` : "Шагов пока нет"}
                render={<Link to="/settings/templates/$id" params={{ id: String(t.id) }} />}
              />
            ))}
          </List>
        </Card>
      )}
    </Page>
  );
}
