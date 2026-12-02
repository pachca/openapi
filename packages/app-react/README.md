# @pachca/app-react

React для приложений Пачки: хуки к данным приложения и компоненты экранов. Новое приложение создаёт `npm create @pachca/app@latest <папка>`, версия пакета всегда равна версии `@pachca/app-sdk`.

## Хуки

`@pachca/app-react` это хуки поверх `window.pachca`, который подставляет платформа: `useQuery`, `useMutation`, `useAction`, `useJob`, `useJobStatus`, `usePachca`. Аргументы и результаты типизированы функциями сервера.

## Компоненты

`@pachca/app-react/ui` это дизайн-система Пачки: раскладка, списки, таблицы, доски, формы, окна и уведомления. Компоненты сами подстраиваются под место, где открыто приложение. На компьютере это широкое основное окно Пачки или узкая боковая панель рядом с чатом (от 350 пикселей), а на телефоне весь экран приложения Пачки для iOS и Android, где компоненты рассчитаны на касание. Светлая и тёмная тема, клавиатура, загрузка и ошибки в них уже есть. Компонент принимает значение, отдаёт значение, а обработчик возвращает промис. Стили подключает первая строка `src/styles.css`:

```css
@import "@pachca/app-react/ui.css";
```

```tsx
import { useMutation, useQuery } from "@pachca/app-react";
import { FormDialog, Input, List, ListItem, useForm } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Requests() {
  const requests = useQuery(api.requests.list);
  return <List empty="Заявок пока нет">{requests?.map((one) => <ListItem key={one._id} title={one.title} />)}</List>;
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

Компоненты окрашены в цвет пространства, если сотрудник видит Пачку в нём, и выглядят так же, как Пачка вокруг приложения: цвет приходит от платформы до первого кадра и меняется на лету. Свой стиль задают переменные `--pachca-primary`, `--pachca-primary-fg`, `--pachca-font`, `--pachca-radius` и `--pachca-radius-button` после импорта, цвета парой `light-dark(светлая тема, тёмная тема)`. Свой цвет заменяет цвет пространства вместе со сбросом его входов `--pachca-space-l`, `-c`, `-h`, `-tint` и `-chroma` значением `initial` в том же `:root`. Готовый цвет для `canvas` даёт `getComputedStyle(элемент).color` у элемента с `color: var(--pachca-primary)` в CSS, код читает его при отрисовке. Окна, списки и меню построены на Base UI (зависимость пакета), контуры значков взяты из Lucide и Feather, лицензии в `THIRD_PARTY_LICENSES`.
