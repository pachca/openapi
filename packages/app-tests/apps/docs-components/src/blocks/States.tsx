import { Banner, Button, Empty, ErrorScreen, Grid, Heading, List, Stack, toast } from "@pachca/app-react/ui";

/**
 * Четыре состояния экрана кроме данных. Загрузка: `items?.value` от `useQuery` уходит в список, таблицу, доску, график или
 * календарь как есть, заготовки они рисуют сами. Пусто: `empty` списка или таблицы говорит, что сделать первым. Ошибка:
 * после хуков `if (items && items.isErr()) return <ErrorScreen error={items.error} />`, вкладки остаются. Нет прав: `Empty` с
 * замком на месте экрана, а то, что остаётся на экране надолго, говорит `Banner`.
 */
export function States() {
  return (
    <>
      <Banner tone="yellow" title="Не у всех есть права">
        Администратор видит настройки, остальные только записи
      </Banner>
      <Grid min={300}>
        <Stack>
          <Heading level={3}>Загрузка</Heading>
          <List ariaLabel="Заявки">{undefined}</List>
        </Stack>
        <Stack>
          <Heading level={3}>Пусто</Heading>
          <List
            ariaLabel="Заявки"
            empty={
              <Empty
                icon="clipboard-list"
                title="Заявок пока нет"
                description="Здесь появятся заявки отдела"
                actions={
                  <Button variant="primary" icon="plus" onClick={() => toast("Открыли форму заявки")}>
                    Заявка
                  </Button>
                }
              />
            }
          >
            {[]}
          </List>
        </Stack>
        <Stack>
          <Heading level={3}>Ошибка</Heading>
          <ErrorScreen error={new Error("Сервер не ответил")} onRetry={() => toast("Повторяем запрос")} />
        </Stack>
        <Stack>
          <Heading level={3}>Нет прав</Heading>
          <Empty icon="lock" title="Раздел для администраторов" description="Попросите доступ у администратора пространства" />
        </Stack>
      </Grid>
    </>
  );
}
