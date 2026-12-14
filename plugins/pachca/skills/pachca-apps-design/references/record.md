# A record: editing and discussion

Two things that happen around one record, as code that `check` and `build` pass on: editing it in the panel it was opened in, and the comments under it. Which block a screen starts from and how data gets in: [screens.md](screens.md).

## Record edited in its panel

A record opened in a `Sheet` is edited in the same panel: «Редактировать» in `actions` swaps the content for the form, the header gets a back arrow (`onBack`) and the title «Редактирование заявки», the one save button stands under the fields on the left and stays disabled until something changed. After saving the form goes back to the record by `onBack` itself. `unsaved` keeps what was typed: the arrow, Esc and a press outside ask first.

<!-- prettier-ignore -->
```tsx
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
              <Input label="Что купить" required maxLength={120} {...form.field("title")} />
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
```

## Comments and chat

The text of a message or a comment is written in a `MessageInput`: the send button is inside it, Enter sends, Shift+Enter breaks the line, the app's icons stand under the text. Under the comments of a record it is `compact` (one row while it is empty) with the author's `Avatar` in `start`; under a `MessageList` of a chat screen it is the full field.

In a panel the comments stand in a tab of their own («Описание», «Переписка») or right under the facts: below the fold nobody finds them. On the server they are a table `comments` with `v.ref` to the record and an index by it, a query with the author's name and photo from `people`, and a mutation that checks who may see the record. Deleting the record deletes its comments first, in the same mutation, otherwise it is refused with `ref_in_use`.

<!-- prettier-ignore -->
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
          start={<Avatar name="Анна Орлова" decorative />}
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
