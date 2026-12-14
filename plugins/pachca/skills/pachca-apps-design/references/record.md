# A record: editing and discussion

Two things that happen around one record, as code that `check` and `build` pass on: editing it in the panel it was opened in, and the comments under it. Which block a screen starts from and how data gets in: [screens.md](screens.md).

## Record edited in its panel

A record opened in a `Sheet` is edited in the same panel: «Редактировать» under its name swaps the content for the form, the header gets a back arrow (`onBack`) and the title «Редактирование заявки», the one save button stands under the fields on the left and stays disabled until something changed. `inline` keeps the panel open after saving. What was typed is not lost silently: the arrow and the cross ask first.

```tsx
export function SheetEditExample() {
  const [request, setRequest] = useState({ title: "Ноутбук для дизайнера", sum: 189990 as number | null, category: "tech", comment: "Договорились о рассрочке на три месяца, ждём счёт от поставщика" });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const form = useForm(request);
  const mayLeave = async () => !editing || !form.changed || (await confirm({ title: "Несохранённые изменения", text: "Изменения в заявке пропадут.", confirm: "Не сохранять", danger: true }));
  const close = async () => {
    if (!(await mayLeave())) return;
    setEditing(false);
    setOpen(false);
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>Открыть заявку</Button>
      {open && (
        <Sheet title={editing ? "Редактирование заявки" : "Заявка"} description={editing ? undefined : "Подана 8 декабря"} onBack={editing ? async () => (await mayLeave()) && setEditing(false) : undefined} onClose={close}>
          {editing ? (
            // inline: после сохранения панель остаётся открытой и возвращается к записи
            <Form
              inline
              submit="Сохранить изменения"
              disabled={!form.changed}
              onSubmit={() => {
                setRequest(form.values);
                setEditing(false);
                toast("Заявка сохранена", { tone: "success" });
              }}
            >
              <Input label="Что купить" required maxLength={120} {...form.field("title")} />
              <NumberInput label="Сумма" unit="₽" required min={1} {...form.field("sum")} />
              <Select label="Категория" required options={CATEGORIES} {...form.field("category")} />
              <Textarea label="Комментарий" maxLength={500} {...form.field("comment")} />
            </Form>
          ) : (
            <>
              <Heading
                below
                actions={
                  <Button
                    icon="edit"
                    onClick={() => {
                      form.reset(request); // правка начинается с того, что в заявке сейчас
                      setEditing(true);
                    }}
                  >
                    Редактировать
                  </Button>
                }
              >
                {request.title}
              </Heading>
              <Facts
                items={[
                  { label: "Сумма", value: `${(request.sum ?? 0).toLocaleString("ru-RU")} ₽` },
                  { label: "Категория", value: CATEGORIES[request.category as keyof typeof CATEGORIES] },
                  ...(request.comment ? [{ label: "Комментарий", value: request.comment }] : []),
                ]}
              />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
```

## Comments and chat

The text of a message or a comment is written in a `MessageInput`: the send button is inside it, Enter sends, Shift+Enter breaks the line, the app's icons stand under the text. Under the comments of a record it is `compact` (one row while it is empty) with the author's `Avatar` in `start`; under a `MessageList` of a chat screen it is the full field.

```tsx
export function MessageInputExample() {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <Card title="Комментарии">
      <Stack gap={4}>
        <Message name="Игорь Смирнов" time="10:40">
          Макет экрана настроек готов, посмотрите до пятницы
        </Message>
        <Message name="Дарья Титова" time="10:42">
          Посмотрела: в узком окне кнопка уезжает под текст
        </Message>
        {sent.map((text, index) => (
          <Message key={index} name="Анна Орлова" time="10:44">
            {text}
          </Message>
        ))}
        <MessageInput
          compact
          placeholder="Комментарий к задаче"
          start={<Avatar name="Анна Орлова" size={36} decorative />}
          actions={
            <>
              <IconButton icon="paperclip" label="Прикрепить файл" onClick={() => toast("Открыли выбор файла")} />
              <IconButton icon="at-sign" label="Упомянуть" onClick={() => toast("Открыли список сотрудников")} />
            </>
          }
          onSend={(text) => setSent((list) => [...list, text])}
        />
      </Stack>
    </Card>
  );
}
```
