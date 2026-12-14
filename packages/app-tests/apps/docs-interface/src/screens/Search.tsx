import { useState } from "react";
import { useAction } from "@pachca/app-react";
import { Card, Empty, Form, Input, List, ListItem, useForm } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";

type Item = { id: string; name: string };

export function SearchScreen() {
  const search = useAction(api.catalog.search);
  const form = useForm({ text: "" });
  const [items, setItems] = useState<Item[]>();

  return (
    <>
      <Card>
        <Form submit="Найти" onSubmit={async () => setItems(await search(form.values))}>
          <Input label="Название товара" hideLabel placeholder="Название товара" required {...form.field("text")} />
        </Form>
      </Card>
      {items && (
        <List ariaLabel="Товары" empty={<Empty title="Ничего не нашлось" />}>
          {items.map((item) => (
            <ListItem key={item.id} title={item.name} />
          ))}
        </List>
      )}
    </>
  );
}
