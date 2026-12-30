import { ErrorScreen } from "@pachca/app-react/ui";
import { useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "@pachca/app-react";
import {
  Avatar,
  Badge,
  Banner,
  Button,
  Card,
  errorText,
  Form,
  Heading,
  Input,
  Loading,
  Markdown,
  ListInput,
  Page,
  PeopleMultiSelect,
  Poll,
  Row,
  SettingsRow,
  Split,
  Stack,
  Switch,
  Text,
  Textarea,
  Segments,
  useForm,
  type IconName,
  type ListInputItem,
  Select,
} from "@pachca/app-react/ui";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import type { Id, FileId } from "@pachca/app-sdk/server";
import { api } from "../../_generated/api";
import { count } from "../../shared/words";
import { LIMITS } from "../../shared/limits";
import { closesAtOf, remindsAtOf, TermFields, termValues } from "../TermFields";
import { moment } from "../time";
import { useChats } from "../useChats";

type Flag = "multiple" | "anonymous" | "addOptions" | "revote" | "shuffle" | "quiz" | "afterClose";
type Tone = "gray" | "blue" | "green" | "yellow" | "red" | "purple";

/** Готовые наборы вариантов: с них начинают, пока своих ещё нет. */
const PRESETS = [
  { label: "Да / Нет", options: ["Да", "Нет"] },
  { label: "За / Против", options: ["За", "Против", "Воздержусь"] },
  { label: "Оценка 1–5", options: ["1", "2", "3", "4", "5"] },
  { label: "Дни недели", options: ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница"] },
];
const ready = (options: { label: string; correct?: boolean }[]): ListInputItem[] => options.map((option, i) => ({ id: `ready-${i}`, ...option }));

/** Картинка варианта до загрузки: файл показываем прямо с диска. */
function useLocalImages() {
  const [urls] = useState(() => new Map<File, string>());
  useEffect(
    () => () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    },
    [urls],
  );
  return (image: File | string | undefined): string | undefined => {
    if (!(image instanceof File)) return image;
    const known = urls.get(image);
    if (known) return known;
    const url = URL.createObjectURL(image);
    urls.set(image, url);
    return url;
  };
}

export function NewPollScreen() {
  const navigate = useNavigate();
  const create = useMutation(api.manage.create);
  const teamResult = useQuery(api.team.list);
  const team = teamResult?.isOk() ? teamResult.value : undefined;
  const meResult = useQuery(api.people.me);
  const me = meResult?.isOk() ? meResult.value : undefined;
  // Автор участвует всегда, в списке приглашённых его нет
  const others = team?.filter((person) => person.id !== me?.id);
  const form = useForm({
    question: "",
    description: "",
    explanation: "",
    options: [] as ListInputItem[],
    multiple: false,
    anonymous: false,
    addOptions: false,
    revote: true,
    shuffle: false,
    quiz: false,
    afterClose: false,
    autoRemind: true,
    audience: "team" as "team" | "chat" | "some",
    chat: "",
    invited: [] as string[],
    ...termValues(),
  });
  // Картинки грузятся по одной при отправке, повтор после отказа не грузит их заново
  const [uploaded] = useState(() => new Map<File, FileId>());
  const [picked, setPicked] = useState<string[]>([]);
  const local = useLocalImages();
  const v = form.values;
  // «Создать такой же»: вопрос, варианты и настройки прежнего опроса встают в форму один раз, срок автор назначает заново
  const { from } = useSearch({ from: "/new" });
  const sourceResult = useQuery(api.manage.template, from ? { id: from as Id<"polls"> } : "skip");
  const source = sourceResult?.isOk() ? sourceResult.value : undefined;
  const [taken, setTaken] = useState<number>();
  if (from && source && taken !== from) {
    setTaken(from);
    form.set({
      question: source.question,
      description: source.description ?? "",
      explanation: source.explanation ?? "",
      options: ready(source.options.map((option) => ({ label: option.label, correct: source.quiz ? option.correct : undefined }))),
      multiple: source.multiple,
      anonymous: source.anonymous,
      addOptions: source.addOptions,
      revote: source.revote,
      shuffle: source.shuffle,
      quiz: source.quiz,
      afterClose: source.afterClose,
      audience: source.everyone ? "team" : source.chat ? "chat" : "some",
      chat: source.chat ?? "",
      invited: source.invited,
    });
  }
  // Опрос для чата: его сотрудников читаем сразу после выбора, чтобы автор видел, сколько человек спросит
  const chats = useChats(v.audience === "chat");
  const readMembers = useAction(api.share.members);
  const [roster, setRoster] = useState<{ chat: string; ids?: string[]; failed?: string }>();
  const chatId = v.audience === "chat" ? v.chat : "";
  useEffect(() => {
    if (!chatId) return;
    let stale = false;
    setRoster({ chat: chatId });
    readMembers({ chatId }).match(
      (ids) => !stale && setRoster({ chat: chatId, ids }),
      (error: unknown) => !stale && setRoster({ chat: chatId, failed: errorText(error) }),
    );
    return () => {
      stale = true;
    };
  }, [chatId, readMembers]);
  if (teamResult && teamResult.isErr()) return <ErrorScreen error={teamResult.error} />;
  if (meResult && meResult.isErr()) return <ErrorScreen error={meResult.error} />;
  if (sourceResult && sourceResult.isErr()) return <ErrorScreen error={sourceResult.error} />;
  const members = roster?.chat === chatId ? roster : undefined;
  const chatName = chats.options?.find((chat) => chat.value === v.chat)?.label ?? "Чат";

  const upload = (file: File) => pachca.files.upload(api.manage.upload, file);
  // Пустые строки в опрос не идут
  const filled = v.options.filter((option) => option.label.trim() || option.image !== undefined);
  const closesAt = closesAtOf(v);

  const submit = async () => {
    const options = [];
    for (const option of filled) {
      let image;
      if (option.image instanceof File) {
        image = uploaded.get(option.image);
        if (!image) {
          const result = await upload(option.image);
          if (result.isErr()) return result;
          image = result.value;
          uploaded.set(option.image, image);
        }
      }
      options.push({ label: option.label.trim(), image, correct: v.quiz ? !!option.correct : undefined });
    }
    const byChat = v.audience === "chat";
    let invited = v.audience === "team" ? [] : v.invited;
    if (byChat) {
      if (members?.ids) invited = members.ids;
      else {
        const response = await readMembers({ chatId: v.chat });
        if (response.isErr()) return response;
        invited = response.value;
      }
    }
    const idResult = await create({
      question: v.question,
      description: v.description || undefined,
      explanation: v.quiz ? v.explanation || undefined : undefined,
      options,
      everyone: v.audience === "team",
      // Состав чата мог не дочитаться или не прочитаться: тогда читаем здесь, и отказ покажет форма
      invited,
      chat: byChat ? { id: v.chat, name: chatName } : undefined,
      multiple: v.multiple,
      anonymous: v.anonymous,
      addOptions: v.addOptions,
      revote: v.revote,
      shuffle: v.shuffle,
      quiz: v.quiz,
      afterClose: v.afterClose,
      autoRemind: v.autoRemind && remindsAtOf(closesAt) !== null,
      closesAt,
    });
    if (idResult.isErr()) return idResult;
    const id = idResult.value;
    // Экран опроса сразу предложит отправить его в чат
    await navigate({ to: "/polls/$id", params: { id: String(id) }, search: { created: true } });
  };

  const setting = (name: Flag, icon: IconName, tone: Tone, title: string, description: string, fixed?: boolean) => (
    <SettingsRow start={<Avatar name={title} icon={icon} tone={tone} shape="square" decorative />} title={title} description={description}>
      <Switch label={title} hideLabel {...form.check(name)} checked={fixed ?? v[name]} disabled={fixed !== undefined} />
    </SettingsRow>
  );
  const small = v.audience === "some" ? v.invited.length + 1 < 5 : v.audience === "chat" ? (members?.ids?.length ?? 5) < 5 : (team?.length ?? 5) < 5;
  const rows = Math.max(v.options.length, 2);
  // Пока вариантов нет, участник увидел бы две пустые строки: показываем их с номерами
  const shown = filled.length > 0 ? filled : [1, 2].map((n) => ({ id: `empty-${n}`, label: `Вариант ${n}`, image: undefined }));
  const options = shown.map((option) => ({ value: option.id, label: option.label, image: local(option.image) }));
  const anonymous = v.anonymous;
  const people = (n: number) => count(n, "человек", "человека", "человек");
  const audience =
    v.audience === "team"
      ? `Отвечает вся команда${team ? `: ${people(team.length)}` : ""}.`
      : v.audience === "chat"
        ? v.chat
          ? `Отвечают участники чата «${chatName}»${members?.ids ? `: ${people(members.ids.length)}` : ""}.`
          : "Отвечают участники чата, который вы выберете."
        : v.invited.length > 0
          ? `Отвечаете вы и выбранные: ${people(v.invited.length + 1)}.`
          : "Отвечаете вы и те, кого выберете.";

  const preview = (
    <Card title="Так увидят участники">
      <Stack gap={8}>
        <Heading level={2}>{v.question.trim() || "Ваш вопрос"}</Heading>
        {v.description.trim() && <Markdown text={v.description} />}
        {(closesAt !== undefined || anonymous || v.multiple || !v.revote || v.quiz) && (
          <Row gap={4}>
            {closesAt !== undefined && <Badge icon="clock">до {moment(closesAt)}</Badge>}
            {anonymous && (
              <Badge tone="purple" icon="eye-off">
                Анонимно
              </Badge>
            )}
            {v.multiple && <Badge icon="list-checks">Несколько ответов</Badge>}
            {(!v.revote || v.quiz) && <Badge icon="lock">Голос не изменить</Badge>}
          </Row>
        )}
      </Stack>
      <Poll
        key={`${v.multiple}-${v.revote}-${v.quiz}`}
        ariaLabel="Предпросмотр опроса"
        results={false}
        options={options}
        confirm={!v.revote || v.quiz}
        onAdd={v.addOptions && !v.quiz ? () => {} : undefined}
        {...(v.multiple
          ? { multiple: true as const, value: picked, onChange: (values: string[]) => setPicked(values) }
          : { value: picked[0], onChange: (value: string) => setPicked([value]) })}
      />
      <Text tone="muted" size="sm">
        {audience} {anonymous || v.afterClose ? "Итоги откроются после завершения." : "Итоги видны сразу после ответа."}
      </Text>
    </Card>
  );

  // Заготовка ещё читается: пустая форма мелькнула бы перед заполненной
  if (from && source === undefined) {
    return (
      <Page title="Новый опрос" back={<Link to="/" />}>
        <Loading />
      </Page>
    );
  }

  return (
    <Page title="Новый опрос" back={<Link to="/" />}>
      <Split narrow="hidden" aside={preview}>
        <Form head submit="Создать опрос" onSubmit={submit}>
          {from && source?.pictures && <Banner>Картинки вариантов в новый опрос не перешли: приложите их заново.</Banner>}
          <Card>
            <Input label="Вопрос" placeholder="Где празднуем конец года?" required maxLength={LIMITS.question} {...form.field("question")} />
            <Textarea label="Описание" placeholder="Необязательно: что важно знать перед ответом" rows={2} maxLength={LIMITS.description} {...form.field("description")} />
            <ListInput
              label="Варианты ответа"
              required
              images
              maxImageSize={LIMITS.image}
              maxLength={LIMITS.option}
              max={LIMITS.options}
              correct={v.quiz ? (v.multiple ? "many" : "one") : undefined}
              hint={
                v.quiz
                  ? "Отметьте слева правильный ответ"
                  : rows < LIMITS.options
                    ? `Картинку можно приложить к тексту или оставить вместо него. Можно добавить ещё: ${LIMITS.options - rows}`
                    : "Больше вариантов добавить нельзя"
              }
              {...form.field("options")}
            />
            {filled.length === 0 && (
              <Row gap={8} align="center">
                <Text tone="muted" size="sm">
                  Начать с готовых:
                </Text>
                {PRESETS.map((preset) => (
                  <Button key={preset.label} size="sm" onClick={() => form.set("options", ready(preset.options.map((label) => ({ label }))))}>
                    {preset.label}
                  </Button>
                ))}
              </Row>
            )}
          </Card>

          <Card title="Как отвечают">
            {setting("multiple", "list-checks", "blue", "Несколько ответов", "Можно выбрать больше одного варианта")}
            {setting("addOptions", "plus", "green", "Свои варианты", "Участники могут предложить вариант, которого нет", v.quiz ? false : undefined)}
            {setting("revote", "refresh-cw", "yellow", "Можно передумать", "Голос меняют, пока опрос идёт", v.quiz ? false : undefined)}
            {setting("shuffle", "arrow-up-down", "gray", "Случайный порядок", "У каждого участника варианты стоят по-своему")}
            {setting("quiz", "graduation-cap", "red", "Викторина", "Есть правильный ответ, он открывается после голоса")}
            {v.quiz && (
              <Textarea
                label="Пояснение к ответу"
                placeholder="Необязательно: почему ответ именно такой"
                hint="Участник прочитает его после своего голоса, вместе с правильным ответом"
                rows={2}
                maxLength={LIMITS.explanation}
                {...form.field("explanation")}
              />
            )}
          </Card>

          <Card title="Имена и итоги">
            {setting("anonymous", "eye-off", "purple", "Анонимный опрос", "Кто что выбрал, не увидит никто, и вы тоже")}
            {setting("afterClose", "chart-column", "blue", "Итоги после завершения", "Пока опрос идёт, чужие голоса не видны", anonymous ? true : undefined)}
            {anonymous && small && <Banner tone="yellow">В маленькой группе ответы легко угадать, даже без имён.</Banner>}
          </Card>

          <Card title="Кто отвечает и до когда">
            <Segments
              label="Участники"
              {...form.field("audience")}
              options={[
                { value: "team", label: "Вся команда" },
                { value: "chat", label: "Участники чата" },
                { value: "some", label: "Выбранные" },
              ]}
            />
            {v.audience === "chat" && chats.failed && <Banner tone="yellow">Чаты не загрузились: {chats.failed}. Выберите участников сами.</Banner>}
            {v.audience === "chat" && (
              <Select
          searchable
                label="Чат"
                required
                placeholder="Выберите чат"
                options={chats.options}
                error={members?.failed}
                hint={
                  !v.chat
                    ? "Опрос увидят и ответят только сотрудники этого чата"
                    : members?.ids
                      ? `Опрос увидят ${people(members.ids.length)}: сотрудники чата на момент создания. Кто придёт в чат позже, в опрос не попадёт`
                      : "Читаем участников чата"
                }
                {...form.field("chat")}
              />
            )}
            {v.audience === "some" && <PeopleMultiSelect label="Кого спросить" required options={others} hint="Вы участвуете всегда" {...form.field("invited")} />}
            <TermFields term={form.field("term")} date={form.field("date")} time={form.field("time")} remind={form.check("autoRemind")} />
          </Card>
        </Form>
      </Split>
    </Page>
  );
}
