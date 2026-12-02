import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Button,
  Card,
  Divider,
  Filter,
  Grid,
  Heading,
  List,
  ListItem,
  NavTab,
  NavTabs,
  Page,
  Person,
  Row,
  SearchInput,
  Stack,
  Text,
  Toolbar,
} from "@pachca/app-react/ui";

export function PageExample() {
  return (
    <Page
      tabs={
        <NavTabs>
          <NavTab render={<Link to="/requests" />}>Заявки</NavTab>
          <NavTab render={<Link to="/archive" />}>Архив</NavTab>
          <NavTab render={<Link to="/settings" />}>Настройки</NavTab>
        </NavTabs>
      }
      actions={
        <Button variant="primary" icon="plus">
          Заявка
        </Button>
      }
    >
      <List label="Заявки">
        <ListItem title="Монитор 27 дюймов" description="Дарья Титова" meta="до 10 декабря" />
        <ListItem title="Доступ к аналитике" description="Марат Галеев" meta="до 4 декабря" />
        <ListItem title="Пропуск в новый офис" description="Анна Орлова" meta="до 15 декабря" />
      </List>
    </Page>
  );
}

export function ToolbarExample() {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<"open" | "done">("open");
  return (
    <Toolbar
      actions={
        <Button variant="primary" icon="plus">
          Заявка
        </Button>
      }
    >
      <SearchInput value={query} onChange={setQuery} placeholder="Поиск заявок…" />
      <Filter
        label="Состояние"
        value={state}
        onChange={setState}
        options={{ open: "Открытые", done: "Готовые" }}
      />
    </Toolbar>
  );
}

export function StackExample() {
  return (
    <Stack gap={12}>
      <Person name="Дарья Титова" description="Дизайнер" />
      <Text>Монитор нужен к понедельнику: на старом мигает половина экрана.</Text>
      <Text tone="muted" size="sm">
        Сегодня, 12:40
      </Text>
    </Stack>
  );
}

export function RowExample() {
  return (
    <Row justify="between">
      <Person name="Марат Галеев" description="Просит доступ к аналитике" />
      <Row>
        <Button>Отклонить</Button>
        <Button variant="primary">Согласовать</Button>
      </Row>
    </Row>
  );
}

export function GridExample() {
  return (
    <Grid min={180}>
      <Card title="Техника" description="12 заявок" />
      <Card title="Доступы" description="8 заявок" />
      <Card title="Офис" description="3 заявки" />
    </Grid>
  );
}

export function HeadingExample() {
  return (
    <Stack gap={12}>
      <Heading level={1}>Отпуск в декабре</Heading>
      <Heading
        actions={
          <Button size="sm" icon="plus">
            Дни
          </Button>
        }
      >
        Кого не будет
      </Heading>
      <Heading level={3}>Отдел продаж</Heading>
    </Stack>
  );
}

export function TextExample() {
  return (
    <Stack gap={8}>
      <Text size="lg" strong>
        Переезд в новый офис
      </Text>
      <Text>Переезжаем 14 декабря. Подпишите коробки и оставьте их у своего стола до вечера пятницы.</Text>
      <Text tone="muted" size="sm">
        Изменено вчера в 18:20
      </Text>
      <Text tone="red">Срок прошёл 28 ноября</Text>
    </Stack>
  );
}

export function DividerExample() {
  return (
    <Stack>
      <Text>Заявку увидят ваш руководитель и бухгалтерия.</Text>
      <Divider />
      <Button wide icon="plus">
        Новая заявка
      </Button>
      <Divider label="или" />
      <Button wide icon="copy">
        Повторить прошлую
      </Button>
    </Stack>
  );
}
