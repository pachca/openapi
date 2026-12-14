import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Button,
  Card,
  CodeBlock,
  Divider,
  ExpandableText,
  Facts,
  Grid,
  Heading,
  List,
  ListItem,
  Markdown,
  NavTabs,
  Page,
  Person,
  Row,
  Segments,
  Split,
  Stack,
  Text,
  toast,
  Toolbar,
} from "@pachca/app-react/ui";

export function PageExample() {
  return (
    <Page
      tabs={
        <NavTabs
          items={[
            { label: "Заявки", render: <Link to="/requests" /> },
            { label: "Архив", render: <Link to="/archive" /> },
            { label: "Настройки", render: <Link to="/settings" /> },
          ]}
        />
      }
      actions={
        <Button variant="primary" icon="plus">
          Заявка
        </Button>
      }
    >
      <List ariaLabel="Заявки">
        <ListItem title="Монитор 27 дюймов" description="Дарья Титова" meta="до 10 декабря" />
        <ListItem title="Доступ к аналитике" description="Марат Галеев" meta="до 4 декабря" />
        <ListItem title="Пропуск в новый офис" description="Анна Орлова" meta="до 15 декабря" />
      </List>
    </Page>
  );
}

export function ToolbarExample() {
  const [state, setState] = useState<"open" | "done">("open");
  return (
    <Toolbar
      actions={
        <Button variant="primary" icon="plus">
          Заявка
        </Button>
      }
    >
      {/* Поиск в эту строку не ставят: он стоит в шапке экрана, `search` у `Page` или `head` у `SearchInput` */}
      <Text strong>Заявок: 24</Text>
      <Segments
        hideLabel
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
          <Button icon="plus">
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

export function MarkdownExample() {
  const text = [
    "Монитор нужен **к понедельнику**: на старом мигает половина экрана.",
    "- 27 дюймов, матовый экран",
    "- подставка с регулировкой высоты",
    "",
    "> Подойдёт и монитор со склада, если он исправен.",
    "",
    "",
    "Модель: https://example.com/monitor-27, артикул `MN-27-4K`, вопросы к @galeev",
  ].join("\n");
  return (
    <Card title="Монитор 27 дюймов">
      <Markdown text={text} onMention={(nickname) => toast(`Профиль @${nickname}`)} />
    </Card>
  );
}

export function ExpandableTextExample() {
  const text =
    "Переезжаем 14 декабря. Подпишите коробки своим именем и номером стола, а технику оставьте на месте: " +
    "её перевезёт подрядчик и подключит к утру понедельника. Личные вещи заберите до вечера пятницы. " +
    "Пропуска в новый офис выдадут на ресепшене, ключи от шкафчиков у администратора. " +
    "Если что-то потеряется при переезде, напишите в канал «Офис».";
  return (
    <Card title="Переезд в новый офис">
      <ExpandableText lines={3}>
        <Text>{text}</Text>
      </ExpandableText>
    </Card>
  );
}

export function CodeBlockExample() {
  return <CodeBlock language="json" ariaLabel="Пример ответа" code={'{\n  "id": 142,\n  "status": "approved"\n}'} />;
}

export function SplitExample() {
  return (
    <Split
      aside={
        <Card title="Сводка">
          <Facts
            items={[
              { label: "Сумма", value: "74 900 ₽" },
              { label: "Срок", value: "20 декабря" },
              { label: "Автор", value: "Игорь Смирнов" },
            ]}
          />
        </Card>
      }
      footer={
        <Card title="Под обеими колонками">
          <Text tone="muted">Сюда ставят широкую таблицу или графики</Text>
        </Card>
      }
    >
      <Card title="Кофемашина на 3-й этаж" description="Главная колонка">
        <Text>Старая течёт, чинить дороже новой. Нужна до конца месяца.</Text>
      </Card>
      <Card title="Комментарии">
        <Text tone="muted">Комментариев пока нет</Text>
      </Card>
    </Split>
  );
}
