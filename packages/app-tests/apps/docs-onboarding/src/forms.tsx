import { createContext, useContext } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@pachca/app-react";
import { ErrorScreen, DateInput, FormDialog, Input, PeopleSelect, Segments, Select, toast, today, useForm } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../_generated/api";
import { KINDS } from "../shared/plans";

export type FormName = "newcomer" | "template" | "material";

export const FormsContext = createContext<(form: FormName) => void>(() => {});

/** Открыть окно добавления с любого экрана: из шапки и из пустого списка. */
export const useOpenForm = () => useContext(FormsContext);

/** Новичок: кто, когда выходит, кто наставник и по какому шаблону план. */
export function NewNewcomer({ onClose }: { onClose: () => void }) {
  const add = useMutation(api.newcomers.add);
  const teamResult = useQuery(api.team.list);
  const templatesResult = useQuery(api.templates.list);
  const navigate = useNavigate();
  const form = useForm({ userId: "", startsOn: today(), mentor: "", template: "" });
  if (teamResult && teamResult.isErr()) return <ErrorScreen error={teamResult.error} />;
  const team = teamResult?.value;
  if (templatesResult && templatesResult.isErr()) return <ErrorScreen error={templatesResult.error} />;
  const templates = templatesResult?.value;
  const submit = async () => {
    const idResult = await add({ ...form.values, template: Number(form.values.template) as Id<"templates"> });
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    onClose();
    toast("Новичок добавлен", { tone: "success", description: "В день выхода бот поздоровается с ним и напомнит наставнику" });
    await navigate({ to: "/newcomers/$id", params: { id: String(id) } });
  };
  return (
    <FormDialog title="Добавить новичка" submit="Добавить" onSubmit={submit} onClose={onClose}>
      <PeopleSelect label="Сотрудник" required options={team} {...form.field("userId")} />
      <DateInput label="Первый рабочий день" required yearArrows={false} {...form.field("startsOn")} />
      <PeopleSelect label="Наставник" required options={team?.filter((p) => p.id !== form.values.userId)} {...form.field("mentor")} />
      <Select
        label="Шаблон плана"
        required
        hint="Шаги шаблона станут планом новичка, правка шаблона его уже не изменит"
        options={templates?.map((t) => ({ value: String(t.id), label: t.title }))}
        {...form.field("template")}
      />
    </FormDialog>
  );
}

/** Новый шаблон сразу открывается: шаги добавляют на его экране. */
export function NewTemplate({ onClose }: { onClose: () => void }) {
  const create = useMutation(api.templates.create);
  const navigate = useNavigate();
  const form = useForm({ title: "" });
  const submit = async () => {
    const idResult = await create(form.values);
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    onClose();
    await navigate({ to: "/settings/templates/$id", params: { id: String(id) } });
  };
  return (
    <FormDialog title="Новый шаблон" submit="Создать" onSubmit={submit} onClose={onClose}>
      <Input label="Название" required maxLength={120} placeholder="Отдел продаж" {...form.field("title")} />
    </FormDialog>
  );
}

type Material = { _id: Id<"materials">; title: string; kind: string; url: string; note?: string };

/** Окно материала: без `material` добавляет новый, с ним правит этот. */
export function NewMaterial({ material, onClose }: { material?: Material; onClose: () => void }) {
  const add = useMutation(api.materials.add);
  const update = useMutation(api.materials.update);
  const form = useForm({ title: material?.title ?? "", kind: material?.kind ?? "course", url: material?.url ?? "", note: material?.note ?? "" });
  const save = () => {
    const values = { ...form.values, note: form.values.note || undefined };
    return material ? update({ id: material._id, ...values }) : add(values);
  };
  return (
    <FormDialog title={material ? "Материал" : "Новый материал"} submit={material ? "Сохранить" : "Добавить"} disabled={Boolean(material) && !form.changed} onSubmit={save} onClose={onClose}>
      <Segments label="Что это" options={Object.fromEntries(Object.entries(KINDS).map(([key, kind]) => [key, kind.name]))} {...form.field("kind")} />
      <Input label="Название" required maxLength={120} {...form.field("title")} />
      <Input label="Ссылка" type="url" required placeholder="https://" {...form.field("url")} />
      <Input label="Пояснение" maxLength={200} placeholder="3 урока, 25 минут" {...form.field("note")} />
    </FormDialog>
  );
}

