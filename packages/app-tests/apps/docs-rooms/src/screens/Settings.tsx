import { useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@pachca/app-react";
import { Link } from "@tanstack/react-router";
import { ErrorScreen, Button, Card, Checkbox, confirm, Empty, FormDialog, Input, List, ListItem, Loading, Menu, NumberInput, Page, Select, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { equipment, LIMITS, ZONES, zoneName } from "../../shared/rooms";
import type { Room } from "../BookingForm";

type Office = { _id: Id<"offices">; name: string; offset: number };

function OfficeDialog({ office, onClose }: { office?: Office; onClose: () => void }) {
  const add = useMutation(api.offices.addOffice);
  const update = useMutation(api.offices.updateOffice);
  const form = useForm({ name: office?.name ?? "", zone: String(office?.offset ?? 180) });
  const submit = async () => {
    const values = { name: form.values.name, offset: Number(form.values.zone) };
    if (office) return update({ id: office._id, ...values });
    return add(values);
  };
  return (
    <FormDialog title={office ? "Офис" : "Новый офис"} submit={office ? "Сохранить" : "Добавить"} onSubmit={submit} onClose={onClose}>
      <Input label="Название" required autoFocus maxLength={LIMITS.name} placeholder="Москва · 3 этаж" {...form.field("name")} />
      <Select label="Часовой пояс" required hint="По нему бот напоминает о встрече за 10 минут" options={ZONES} {...form.field("zone")} />
    </FormDialog>
  );
}

function RoomDialog({ office, room, onClose }: { office: Id<"offices">; room?: Room; onClose: () => void }) {
  const add = useMutation(api.offices.addRoom);
  const update = useMutation(api.offices.updateRoom);
  const form = useForm({ name: room?.name ?? "", seats: (room?.seats ?? null) as number | null, screen: room?.screen ?? false, video: room?.video ?? false });
  const submit = async () => {
    const values = { ...form.values, seats: form.values.seats ?? 0 };
    if (room) return update({ id: room._id, ...values });
    return add({ office, ...values });
  };
  return (
    <FormDialog title={room ? "Переговорка" : "Новая переговорка"} submit={room ? "Сохранить" : "Добавить"} onSubmit={submit} onClose={onClose}>
      <Input label="Название" required autoFocus maxLength={LIMITS.name} placeholder="Маяк" {...form.field("name")} />
      <NumberInput label="Сколько человек помещается" required min={1} max={LIMITS.seats} {...form.field("seats")} />
      <Checkbox label="Экран" {...form.check("screen")} />
      <Checkbox label="ВКС" hint="Камера и микрофон для созвона" {...form.check("video")} />
    </FormDialog>
  );
}

/**
 * Настройки: офисы и их переговорки. Отдельный экран аудитории «Администраторы офиса», открывается кнопкой «Настройки» в шапке.
 * Офис это карточка, переговорка строка в ней, правка и удаление в «…».
 */
export function SettingsScreen() {
  const placesResult = useQuery(api.offices.list);
  const removeOffice = useMutation(api.offices.removeOffice);
  const removeRoom = useMutation(api.offices.removeRoom);
  const [office, setOffice] = useState<Office | "new">();
  const places = placesResult?.isOk() ? placesResult.value : undefined;
  const [room, setRoom] = useState<{ office: Id<"offices">; room?: Room }>();
  if (placesResult && placesResult.isErr()) return <ErrorScreen error={placesResult.error} />;

  const page = (children: ReactNode) => (
    <Page
      width="narrow"
      title="Настройки"
      back={<Link to="/book" />}
      actions={
        places?.canManage && (
          <Button icon="plus" onClick={() => setOffice("new")}>
            Офис
          </Button>
        )
      }
    >
      {children}
    </Page>
  );
  if (places === undefined) return page(<Loading />);
  if (!places.canManage) return page(<Empty icon="lock" title="Переговорки настраивает администратор офиса" />);
  const dropRoom = async (r: Room) => {
    if (await confirm({ title: "Удаление переговорки", text: `«${r.name}» пропадёт из списка вместе с прошедшими бронями. Действие нельзя отменить.`, confirm: "Удалить", danger: true })) {
      return removeRoom({ id: r._id });
    }
  };

  return page(
    <>
      {places.offices.length === 0 && (
        <Empty
          icon="building-2"
          title="Офисов пока нет"
          description="Добавьте офис с его часовым поясом, потом переговорки: сколько человек помещается, есть ли экран и ВКС."
          actions={<Button onClick={() => setOffice("new")}>Добавить офис</Button>}
        />
      )}
      {places.offices.map((o) => (
        <Card
          key={o._id}
          title={o.name}
          description={zoneName(o.offset)}
          actions={
            <>
              <Button icon="plus" onClick={() => setRoom({ office: o._id })}>
                Переговорка
              </Button>
              <Menu
                label="Действия с офисом"
                items={[
                  { label: "Редактировать", icon: "edit", onSelect: () => setOffice(o) },
                  "divider",
                  {
                    label: "Удалить",
                    icon: "trash",
                    danger: true,
                    onSelect: async () => {
                      if (await confirm({ title: "Удаление офиса", text: `Офис «${o.name}» пропадёт из списка. Действие нельзя отменить.`, confirm: "Удалить", danger: true })) {
                        return removeOffice({ id: o._id });
                      }
                    },
                  },
                ]}
              />
            </>
          }
        >
          <List ariaLabel={`Переговорки офиса «${o.name}»`} empty="Переговорок пока нет">
              {o.rooms.map((r) => (
                <ListItem
                  key={r._id}
                  title={r.name}
                  description={equipment(r)}
                  onClick={() => setRoom({ office: o._id, room: r })}
                  end={
                    <Menu
                      label="Действия с переговоркой"
                      items={[
                        { label: "Редактировать", icon: "edit", onSelect: () => setRoom({ office: o._id, room: r }) },
                        "divider",
                        { label: "Удалить", icon: "trash", danger: true, onSelect: () => dropRoom(r) },
                      ]}
                    />
                  }
                />
              ))}
            </List>
        </Card>
      ))}
      {office && <OfficeDialog office={office === "new" ? undefined : office} onClose={() => setOffice(undefined)} />}
      {room && <RoomDialog office={room.office} room={room.room} onClose={() => setRoom(undefined)} />}
    </>,
  );
}
