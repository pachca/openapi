import { useState } from "react";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import {
  Banner,
  Button,
  Card,
  Command,
  confirm,
  CopyButton,
  Dialog,
  Drawer,
  EmojiIcon,
  Empty,
  ErrorScreen,
  errorText,
  Facts,
  Loading,
  Person,
  RadioGroup,
  Row,
  Sheet,
  Skeleton,
  Spinner,
  Stack,
  Stat,
  Badge,
  Text,
  toast,
  Form,
  NumberInput,
  Select,
  Textarea,
  useForm,
} from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

export function DialogExample() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Как считаются дни</Button>
      {open && (
        <Dialog title="Как считаются дни отпуска" onClose={close} actions={<Button variant="primary" onClick={close}>Понятно</Button>}>
          <Text>Считаются все дни с первого по последний, выходные тоже. Праздники из отпуска вычитаются.</Text>
        </Dialog>
      )}
    </>
  );
}

export function ConfirmExample() {
  const requestResult = useQuery(api.requests.last);
  const remove = useMutation(api.requests.remove);
  if (requestResult && requestResult.isErr()) return <ErrorScreen error={requestResult.error} />;
  const request = requestResult?.value;
  if (!request) return <Text tone="muted">Заявок пока нет</Text>;

  const drop = async () => {
    const text = `Заявка «${request.title}» пропадёт у всех. Действие нельзя отменить.`;
    if (!(await confirm({ title: "Удаление заявки", text, confirm: "Удалить", danger: true }))) return;
    const removeResult = await remove({ id: request._id });
    if (removeResult.isErr()) return removeResult;
    toast("Заявка удалена", { tone: "success" });
  };
  return (
    <Button icon="trash" onClick={drop}>
      Удалить заявку
    </Button>
  );
}

export function ToastExample() {
  const add = useMutation(api.requests.add);
  const restore = () => add({ title: "Монитор" });
  return (
    <Row>
      <Button onClick={() => toast("Заявка отправлена", { tone: "success" })}>Отправить</Button>
      <Button onClick={() => toast("Заявка удалена", { action: { label: "Вернуть", onClick: restore } })}>
        Удалить
      </Button>
      <Button onClick={() => toast("Напоминание включено", { tone: "info", description: "Пришлём сообщение за день до срока" })}>Напомнить</Button>
    </Row>
  );
}

export function BannerExample() {
  const [shown, setShown] = useState(true);
  return (
    <Stack gap={12}>
      <Banner>Заявки за декабрь принимаем до 25 числа</Banner>
      <Banner
        tone="yellow"
        title="Две заявки ждут вашего согласия"
        actions={<Button>Открыть</Button>}
      >
        Срок первой истекает сегодня в 18:00
      </Banner>
      {shown && <Banner tone="green" title="Отпуск согласован" onClose={() => setShown(false)} />}
      <Banner tone="red" title="Счёт не оплачен">
        Бухгалтерия вернула его: нет подписи руководителя
      </Banner>
      <Banner tone="purple" title="Новое в приложении">
        Заявки теперь можно согласовать прямо из сообщения бота
      </Banner>
      <Banner tone="gray">Черновик видите только вы</Banner>
    </Stack>
  );
}

export function EmptyExample() {
  return (
    <Empty
      icon="clipboard-list"
      title="Заявок пока нет"
      description="Здесь появятся заявки отдела: на технику, доступы и пропуска"
      actions={
        <Button variant="primary" icon="plus">
          Заявка
        </Button>
      }
    />
  );
}

export function LoadingExample() {
  const pageResult = useQuery(api.requests.page, { limit: 200 });
  if (pageResult && pageResult.isErr()) return <ErrorScreen error={pageResult.error} />;
  const page = pageResult?.value;
  if (page === undefined) return <Loading>Собираем отчёт</Loading>;
  return <Stat label="Заявки" value={page.requests.length} />;
}

export function SpinnerExample() {
  return (
    <Row>
      <Spinner />
      <Text tone="muted">Ищем свободную переговорную</Text>
    </Row>
  );
}

export function SkeletonExample() {
  return (
    <Card title="Кто дежурит">
      <Skeleton avatar />
    </Card>
  );
}

/** В роутер: `createRouter({ routeTree, defaultErrorComponent: ErrorScreenExample })` */
export function ErrorScreenExample({ error, reset }: ErrorComponentProps) {
  return <ErrorScreen error={error} onRetry={reset} />;
}

export function ErrorTextExample() {
  const add = useMutation(api.requests.add);
  const [failed, setFailed] = useState<string[]>([]);

  // Строка с ошибкой не мешает остальным, поэтому отказы собираем сами
  const load = async () => {
    const problems: string[] = [];
    for (const [i, title] of ["Монитор", " ", "Гарнитура"].entries()) {
      const response = await add({ title });
      if (response.isErr()) problems.push(`Строка ${i + 1}: ${errorText(response.error)}`);
    }
    setFailed(problems);
  };
  return (
    <Stack gap={12}>
      <Button icon="upload" onClick={load}>
        Загрузить список
      </Button>
      {failed.map((text) => (
        <Text key={text} tone="red">
          {text}
        </Text>
      ))}
    </Stack>
  );
}

export function SheetExample() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Подробнее о заявке</Button>
      {open && (
        <Sheet
          title="Заявка"
          description="№ 142 · Отдел продаж"
          start={<EmojiIcon emoji="🖥️" />}
          headerActions={<CopyButton value="https://example.com/requests/142" label="Скопировать ссылку" />}
          heading="Монитор 27 дюймов"
          actions={
            <>
              <Button variant="primary" icon="check" onClick={close}>
                Согласовать
              </Button>
              <Button icon="x" onClick={close}>
                Отклонить
              </Button>
            </>
          }
          onClose={close}
        >
          <Text>Нужен к понедельнику: на старом мигает половина экрана.</Text>
          <Facts
            items={[
              { label: "Состояние", value: <Badge tone="yellow">Ждёт согласования</Badge> },
              { label: "Автор", value: <Person name="Дарья Титова" /> },
              { label: "Срок", value: "10 декабря" },
              { label: "Сумма", value: "32 900 ₽" },
            ]}
          />
        </Sheet>
      )}
    </>
  );
}

const CATEGORIES = { tech: "Техника", furniture: "Мебель", office: "Канцелярия" };

/**
 * Правка записи в панели: панель показывает запись, кнопка «Редактировать» под названием меняет её содержимое на форму.
 * В шапке стрелка «Назад» и заголовок «Редактирование заявки», кнопка сохранения одна, под полями слева, и неактивна,
 * пока ничего не поменяли. Несохранённое не пропадает молча: с `unsaved` панель сначала спрашивает.
 */
export function SheetEditExample() {
  const [request, setRequest] = useState({ title: "Ноутбук для дизайнера", sum: 189990 as number | null, category: "tech", comment: "Договорились о рассрочке на три месяца, ждём счёт от поставщика" });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const form = useForm(request);
  const close = () => {
    setEditing(false);
    setOpen(false);
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>Открыть заявку</Button>
      {open && (
        <Sheet
          title={editing ? "Редактирование заявки" : "Заявка"}
          description={editing ? undefined : "Подана 8 декабря"}
          onBack={editing ? () => setEditing(false) : undefined}
          unsaved={editing && form.changed}
          heading={!editing && request.title}
          actions={
            !editing && (
              <Button
                icon="edit"
                onClick={() => {
                  form.reset(request); // правка начинается с того, что в заявке сейчас
                  setEditing(true);
                }}
              >
                Редактировать
              </Button>
            )
          }
          onClose={close}
        >
          {editing ? (
            // После сохранения форма сама возвращает к записи: у панели есть onBack
            <Form
              submit="Сохранить изменения"
              disabled={!form.changed}
              onSubmit={() => {
                setRequest(form.values);
                toast("Заявка сохранена", { tone: "success" });
              }}
            >
              <Textarea label="Что купить" rows={1} required maxLength={120} {...form.field("title")} />
              <NumberInput label="Сумма" unit="₽" required min={1} {...form.field("sum")} />
              <Select label="Категория" required options={CATEGORIES} {...form.field("category")} />
              <Textarea label="Комментарий" maxLength={500} {...form.field("comment")} />
            </Form>
          ) : (
            <Facts
              items={[
                { label: "Сумма", value: `${(request.sum ?? 0).toLocaleString("ru-RU")} ₽` },
                { label: "Категория", value: CATEGORIES[request.category as keyof typeof CATEGORIES] },
                ...(request.comment ? [{ label: "Комментарий", value: request.comment }] : []),
              ]}
            />
          )}
        </Sheet>
      )}
    </>
  );
}

export function DrawerExample() {
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState("");
  return (
    <>
      <Button onClick={() => setOpen(true)}>Выбрать переговорку</Button>
      {open && (
        <Drawer
          title="Выберите переговорку"
          description="Свободны сейчас"
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button onClick={() => setOpen(false)}>Отмена</Button>
              <Button variant="primary" onClick={() => setOpen(false)}>Забронировать</Button>
            </>
          }
        >
          <RadioGroup label="Комната" hideLabel value={room} onChange={setRoom} options={{ oka: "Ока, 6 мест", volga: "Волга, 10 мест" }} />
        </Drawer>
      )}
    </>
  );
}

export function CommandExample() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Открыть команды</Button>
      {open && (
        <Command
          ariaLabel="Команды"
          onClose={() => setOpen(false)}
          items={[
            { id: "new", label: "Новая заявка", icon: "plus", keys: ["⌘", "N"], keywords: ["создать"], onSelect: () => toast("Новая заявка") },
            {
              title: "Переход",
              items: [
                { id: "board", label: "Доска заявок", icon: "list", onSelect: () => toast("Доска") },
                { id: "calendar", label: "Календарь отпусков", icon: "calendar", onSelect: () => toast("Календарь") },
              ],
            },
          ]}
        />
      )}
    </>
  );
}
