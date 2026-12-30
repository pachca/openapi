import { useState } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, Avatar, Button, confirm, Empty, Icon, List, ListItem, Loading, Menu, plural, Row, Segments, Toolbar } from "@pachca/app-react/ui";
import { api } from "../../_generated/api";
import { KINDS } from "../../shared/plans";
import { NewMaterial, useOpenForm } from "../forms";

/** Сайт ссылки без «www.»: learn.example.ru. Битый адрес не показываем. */
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const SHOW = { all: "Все", ...Object.fromEntries(Object.entries(KINDS).map(([key, kind]) => [key, `${kind.name}ы`])) };

/** Курсы и документы списком: ссылка открывается в браузере. */
export function MaterialsScreen() {
  const materialsResult = useQuery(api.materials.list);
  const materials = materialsResult?.isOk() ? materialsResult.value : undefined;
  const accessResult = useQuery(api.newcomers.access);
  const remove = useMutation(api.materials.remove);
  const open = useOpenForm();
  const [kind, setKind] = useState("all");
  const access = accessResult?.isOk() ? accessResult.value : undefined;
  const [editing, setEditing] = useState<NonNullable<typeof materials>[number]>();
  if (accessResult && accessResult.isErr()) return <ErrorScreen error={accessResult.error} />;
  if (materialsResult && materialsResult.isErr()) return <ErrorScreen error={materialsResult.error} />;

  if (materials === undefined) return <Loading />;
  if (materials.length === 0) {
    return (
      <Empty
        icon="book-open"
        title="Материалов пока нет"
        description={access?.hr ? "Добавьте курсы и документы, которые новичку стоит открыть в первые дни" : "Здесь появятся курсы и документы для первых дней"}
        actions={access?.hr && <Button onClick={() => open("material")}>Добавить материал</Button>}
      />
    );
  }

  const shown = materials.filter((m) => kind === "all" || m.kind === kind);
  return (
    <>
      <Toolbar count={plural(shown.length, "материал", "материала", "материалов")}>
        <Segments hideLabel label="Какие материалы показать" value={kind} onChange={setKind} options={SHOW} />
      </Toolbar>
      {/* Строка на материал: карточки разной высоты с кнопкой внизу стоят вразнобой, а в списке кнопка справа ровная */}
      <List ariaLabel="Материалы">
        {shown.map((m) => {
          const type = KINDS[m.kind] ?? KINDS.doc!;
          return (
            <ListItem
              key={m._id}
              start={<Avatar name={m.title} icon={type.icon} tone="blue" shape="square" />}
              title={m.title}
              // В подписи сайт: по строке видно, куда она ведёт
              description={[type.name, m.note, host(m.url)].filter(Boolean).join(" · ")}
              // Нажатие на строку открывает материал в браузере, отдельная кнопка не нужна
              render={<a href={m.url} />}
              // Стрелка вверх-вправо: строка открывает материал снаружи. У HR рядом «…» с «Убрать»
              end={
                <Row gap={8} wrap={false}>
                  {access?.hr && (
                    <Menu
                      label="Действия с материалом"
                      items={[
                        { label: "Редактировать", icon: "edit", onSelect: () => setEditing(m) },
                        "divider",
                        {
                          label: "Убрать",
                          icon: "trash",
                          danger: true,
                          onSelect: async () => {
                            if (await confirm({ title: "Убрать материал", text: `«${m.title}» пропадёт из материалов. Ссылки в шагах планов останутся.`, confirm: "Убрать", danger: true })) {
                              return remove({ id: m._id });
                            }
                          },
                        },
                      ]}
                    />
                  )}
                  <Icon name="arrow-up-right" />
                </Row>
              }
            />
          );
        })}
      </List>
      {editing && <NewMaterial material={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}
