# @pachca/app-react

React для приложений Пачки: хуки к данным приложения и компоненты экранов. Новое приложение создаёт `npm create @pachca/app@latest <папка>`, версия пакета всегда равна версии `@pachca/app-sdk`.

## Хуки

`@pachca/app-react` это хуки поверх `window.pachca`, который подставляет платформа: `useQuery`, `useSuspenseQuery`, `useMutation`, `useAction`, `useJob`, `useJobStatus`, `usePachca`. Аргументы и результаты типизированы функциями сервера. Вход сотрудника во внешний сервис (Sentry, Jira и подобные) даёт `useConnector`, картинку файла приложения показывают `FileImage` и `useFileSrc`, виджет из сообщения читает `useWidget`, а при отказе функции `result.isErr()` даёт доступ к `result.error.code`.

## Компоненты

`@pachca/app-react/ui` это дизайн-система Пачки: раскладка, списки, таблицы, доски, формы, окна и уведомления. Компоненты сами подстраиваются, когда приложение открыто во весь экран, в сайдбаре рядом с чатом (от 350 пикселей) или в мобильном приложении Пачки для iOS и Android, и адаптированы для работы на тач-интерфейсах. Светлая и тёмная тема, клавиатура, загрузка и ошибки в них уже есть. Компонент принимает значение, отдаёт значение, а обработчик возвращает результат вызова. При `err` кнопка показывает уведомление, форма сохраняет ввод и показывает причину отказа над кнопкой. Стили подключает первая строка `src/styles.css`:

```css
@import "@pachca/app-react/ui.css";
```

```tsx
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, FormDialog, Input, List, ListItem, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Requests() {
  const requests = useQuery(api.requests.list);
  if (requests && requests.isErr()) return <ErrorScreen error={requests.error} />;
  return <List empty="Заявок пока нет">{requests?.value.map((one) => <ListItem key={one._id} title={one.title} />)}</List>;
}

export function NewRequest({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.requests.add);
  const form = useForm({ title: "" });
  return (
    <FormDialog title="Новая заявка" submit="Создать" onSubmit={() => add(form.values)} onClose={onClose}>
      <Input label="Название" required {...form.field("title")} />
    </FormDialog>
  );
}
```

Готовые части экрана (каркас с разделами, список с фильтром, таблица, запись в панели, сводка и другие) лежат в `dist/blocks`, по файлу на блок. Список с пояснениями в `dist/blocks/README.md`, те же блоки с картинками на https://dev.pachca.com/guides/apps/blocks.

Компоненты окрашены в цвет пространства, если сотрудник видит Пачку в нём, и выглядят так же, как Пачка вокруг приложения: цвет приходит от платформы до первого кадра и меняется на лету. Свой стиль задают переменные `--pachca-primary`, `--pachca-primary-fg`, `--pachca-font`, `--pachca-radius` и `--pachca-radius-button` после импорта, цвета парой `light-dark(светлая тема, тёмная тема)`. Свой `--pachca-primary` заменяет цвет пространства во всех цветах, которые от него зависят. Готовый цвет для `canvas` даёт `getComputedStyle(элемент).color` у элемента с `color: var(--pachca-primary)` в CSS, код читает его при отрисовке. Окна, списки и меню построены на Base UI (зависимость пакета), контуры значков взяты из Lucide и Feather, лицензии в `THIRD_PARTY_LICENSES`.
