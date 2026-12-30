import type { GridBlock, WidgetAction, WidgetBlock, WidgetInnerBlock, WidgetResult, WidgetUserId } from "@pachca/app-sdk/server";
import type { FunctionRef } from "@pachca/app-sdk";
import { useState, type CSSProperties } from "react";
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
import { err } from "@pachca/app-sdk";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";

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
  /** Открыть экран из `path` кнопки, обычно `navigate` роутера */
  onOpen?: (path: string) => unknown;
}

interface Env {
  busy: boolean;
  person: (id: WidgetUserId) => WidgetPerson;
  press: (action: WidgetAction, picked?: { value: unknown }, errorText?: string) => Promise<unknown>;
  open: (path: string) => unknown;
}

/** Число строк читают стили `.pui-widget`: там же пределы остальных блоков, одни и те же в чате и здесь. */
const clamp = (lines = 1) => ({ "--pui-widget-lines": lines }) as CSSProperties;

/** Без имени показать нечего, кроме номера: так видно, что не передан `person`. */
const unknown = (id: WidgetUserId): WidgetPerson => ({ name: `Сотрудник ${id}` });

function Block({ block, env }: { block: WidgetBlock; env: Env }) {
  switch (block.type) {
    case "row":
    case "grid": {
      const { type, blocks, ...rest } = block;
      if (type === "row") return <Row {...rest} wrap={false}>{draw(blocks, env)}</Row>;
      const { columns = 2, gap = 12 } = rest as { columns?: number; gap?: GridBlock["gap"] };
      return <Grid gap={gap} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{draw(blocks, env)}</Grid>;
    }
    case "heading": {
      const { type: _, text, lines, ...rest } = block;
      return <Heading {...rest} style={clamp(lines)}>{text}</Heading>;
    }
    case "text": {
      const { type: _, text, lines = 1, ...rest } = block;
      return <Text {...rest} lines={lines}>{text}</Text>;
    }
    case "markdown": {
      const { type: _, lines, ...rest } = block;
      return <Markdown {...rest} style={clamp(lines)} />;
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
        if (action) return env.press(action, undefined, error);
        if (path !== undefined) return env.open(path);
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
 * высоту задаёт место, где он стоит: `height` и `path` есть только у сообщения. После нажатия кнопки виджет запрашивается заново. Если
 * нужен свой вид, возьмите блоки из `useWidget` и нарисуйте сами.
 */
export function Widget<A>({ fn, args, person, onOpen, className, style, ...rest }: WidgetProps<A>) {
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
        const response = await press(action, picked);
        return response.isErr() && failed ? err({ code: "widget_action", message: failed }) : response;
      } catch (e) {
        if (failed) return err({ code: "widget_action", message: failed });
        throw e;
      } finally {
        setBusy(false);
      }
    },
  };
  return (
    <Stack {...rest} className={cx("pui-widget", className)} style={{ gap: 10, ...style }}>
      {draw(data.blocks, env)}
    </Stack>
  );
}
