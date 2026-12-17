import type { WidgetAction, WidgetBlock, WidgetInnerBlock, WidgetResult, WidgetUserId } from "@pachca/app-sdk/server";
import type { FunctionRef } from "@pachca/app-sdk";
import { useState } from "react";
import { useWidget } from "../index.js";
import { Avatar } from "./Avatar.js";
import { AvatarGroup } from "./AvatarGroup.js";
import { Badge } from "./Badge.js";
import { Banner } from "./Banner.js";
import { BarList } from "./BarList.js";
import { Button } from "./Button.js";
import { confirm } from "./confirm.js";
import { Divider } from "./Divider.js";
import { Dot } from "./Dot.js";
import { errorText } from "./errorText.js";
import { Facts } from "./Facts.js";
import { Grid } from "./Grid.js";
import { Heading } from "./Heading.js";
import { Loading } from "./Loading.js";
import { Markdown } from "./Markdown.js";
import { Person } from "./Person.js";
import { Poll } from "./Poll.js";
import { Progress } from "./Progress.js";
import { Row } from "./Row.js";
import { Sparkline } from "./Sparkline.js";
import { Stack } from "./Stack.js";
import { Stat } from "./Stat.js";
import { Steps } from "./Steps.js";
import { Tag } from "./Tag.js";
import { Text } from "./Text.js";
import { toast } from "./toast.js";
import type { Base } from "./internal/base.js";

/** Сотрудник в виджете: имя и картинка. */
export interface WidgetPerson {
  /** Имя и фамилия */
  name: string;
  /** Ссылка на картинку; без неё инициалы */
  src?: string | null;
}

export interface WidgetProps<A> extends Base<HTMLDivElement> {
  /** Функция `widget` приложения: `api.polls.card`. Та же, что у сообщения в чате */
  fn: FunctionRef<"widget", A, WidgetResult>;
  /** Её аргументы */
  args: A;
  /** Имя и картинка сотрудника по id. В чате их подставляет Пачка, а на своём экране приложение берёт из своих данных */
  person?: (userId: string) => WidgetPerson | undefined;
  /** Открыть экран из `path` виджета и его кнопок, обычно `navigate` роутера */
  onOpen?: (path: string) => unknown;
}

interface Env {
  busy: boolean;
  person: (id: WidgetUserId) => WidgetPerson;
  press: (action: WidgetAction, picked?: { value: unknown }, errorText?: string) => Promise<void>;
  open: (path: string) => unknown;
}

/** Без имени показать нечего, кроме номера: так видно, что не передан `person`. */
const unknown = (id: WidgetUserId): WidgetPerson => ({ name: `Сотрудник ${id}` });

function Block({ block, env }: { block: WidgetBlock; env: Env }) {
  switch (block.type) {
    case "row":
    case "grid": {
      const { type, blocks, ...rest } = block;
      const Container = type === "row" ? Row : Grid;
      return <Container {...rest}>{draw(blocks, env)}</Container>;
    }
    case "heading": {
      const { type: _, text, ...rest } = block;
      return <Heading {...rest}>{text}</Heading>;
    }
    case "text": {
      const { type: _, text, ...rest } = block;
      return <Text {...rest}>{text}</Text>;
    }
    case "markdown": {
      const { type: _, ...rest } = block;
      return <Markdown {...rest} />;
    }
    case "facts":
      return <Facts items={block.items.map(({ label, value }) => ({ label, value: typeof value === "string" ? value : <Block block={value} env={env} /> }))} />;
    case "badge": {
      const { type: _, text, ...rest } = block;
      return <Badge {...rest}>{text}</Badge>;
    }
    case "tag": {
      const { type: _, text, ...rest } = block;
      return <Tag {...rest}>{text}</Tag>;
    }
    case "dot": {
      const { type: _, text, ...rest } = block;
      return <Dot {...rest}>{text}</Dot>;
    }
    case "avatar": {
      const { type: _, userId, ...rest } = block;
      return <Avatar {...rest} {...env.person(userId)} />;
    }
    case "person": {
      const { type: _, userId, ...rest } = block;
      return <Person {...rest} {...env.person(userId)} />;
    }
    case "avatarGroup": {
      const { type: _, userIds, ...rest } = block;
      return <AvatarGroup {...rest} people={userIds.map(env.person)} />;
    }
    case "progress": {
      const { type: _, ...rest } = block;
      return <Progress {...rest} />;
    }
    case "stat": {
      const { type: _, ...rest } = block;
      return <Stat {...rest} />;
    }
    case "sparkline": {
      const { type: _, ...rest } = block;
      return <Sparkline {...rest} />;
    }
    case "barList": {
      const { type: _, ...rest } = block;
      return <BarList {...rest} />;
    }
    case "steps": {
      const { type: _, items, ...rest } = block;
      return <Steps {...rest} items={items.map(({ userId, ...item }) => (userId === undefined ? item : { ...item, person: env.person(userId) }))} />;
    }
    case "banner": {
      const { type: _, text, ...rest } = block;
      return <Banner {...rest}>{text}</Banner>;
    }
    case "divider": {
      const { type: _, ...rest } = block;
      return <Divider {...rest} />;
    }
    case "poll": {
      const { type: _, action, options, disabled, multiple, value, ...rest } = block;
      const common = {
        ...rest,
        options: options.map(({ voters, ...option }) => (voters ? { ...option, voters: voters.map(env.person) } : option)),
        disabled: disabled || env.busy || !action,
        onChange: (picked: unknown) => action && env.press(action, { value: picked }),
      };
      return multiple ? <Poll {...common} multiple value={value as readonly (string | number)[]} /> : <Poll {...common} value={value as string | number} />;
    }
    case "button": {
      const { type: _, text, action, path, confirm: question, error, disabled, ...rest } = block;
      const press = async () => {
        if (question !== undefined && !(await confirm({ title: text, text: question, confirm: text, ...(rest.danger ? { danger: true } : {}) }))) return;
        if (action) await env.press(action, undefined, error);
        else if (path !== undefined) await env.open(path);
      };
      const { href, ...look } = rest;
      return href === undefined ? (
        <Button {...look} disabled={disabled || env.busy} onClick={press}>{text}</Button>
      ) : (
        <Button {...look} href={href} disabled={disabled}>{text}</Button>
      );
    }
  }
}

const draw = (blocks: readonly (WidgetBlock | WidgetInnerBlock)[], env: Env) => blocks.map((block, i) => <Block key={i} block={block} env={env} />);

/**
 * Виджет на экране приложения: вызывает функцию `widget` и рисует её блоки теми же компонентами, что Пачка в чате. Ширину и
 * высоту задаёт место, где он стоит: `size` действует только в ленте. После нажатия кнопки виджет запрашивается заново. Если
 * нужен свой вид, возьмите блоки из `useWidget` и нарисуйте сами.
 */
export function Widget<A>({ fn, args, person, onOpen, ...rest }: WidgetProps<A>) {
  const { data, error, press } = useWidget(fn, args);
  const [busy, setBusy] = useState(false);
  if (error) return <Text tone="muted">{errorText(error)}</Text>;
  if (!data) return <Loading />;
  const env: Env = {
    busy,
    person: (id) => person?.(String(id)) ?? unknown(id),
    open: (path) => onOpen?.(path),
    press: async (action, picked, failed) => {
      setBusy(true);
      try {
        await press(action, picked);
      } catch (e) {
        toast(failed ?? errorText(e), { tone: "error" });
      } finally {
        setBusy(false);
      }
    },
  };
  return (
    <Stack gap={12} {...rest}>
      {draw(data.blocks, env)}
    </Stack>
  );
}
