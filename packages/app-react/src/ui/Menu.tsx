import { cloneElement, useContext, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Button } from "./Button.js";
import { Icon } from "./Icon.js";
import { IconButton } from "./IconButton.js";
import type { IconName } from "./icons.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { cx } from "./internal/cx.js";
import { HeadingRow } from "./internal/headingRow.js";
import { popupPadding } from "./internal/hostControls.js";

export interface MenuAction {
  /** Действие: «Изменить», «Удалить» */
  label: string;
  /** Значок перед текстом */
  icon?: IconName;
  /** Вместо значка слева: кружок цвета `<Dot tone="red" />`, `Avatar` размера 20 */
  start?: ReactNode;
  /** Вторая строка под названием */
  description?: string;
  /** Опасное действие, например удаление: пункт красный. Такое действие ставьте последним */
  danger?: boolean;
  /** Виден, но не нажимается */
  disabled?: boolean;
  /** Галочка справа: пункт это настройка, включённая или нет */
  checked?: boolean;
  /** Приглушённое справа: число или сочетание клавиш через `Kbd`, на телефоне сочетание не видно */
  end?: ReactNode;
  /** Может вернуть промис: пока он не завершится, меню не откроется второй раз, отказ покажет уведомление */
  onSelect?: () => unknown;
  /** Ссылка роутера вместо действия: `render={<Link to="/settings" />}` */
  render?: ReactElement;
}

/** Подпись группы пунктов в меню. */
export interface MenuGroup {
  /** Подпись над пунктами, которые идут за ней до черты или следующей подписи: «Сортировка», «Показывать». Приглушённая строка, как в меню Пачки, сама не нажимается */
  group: string;
}

/** Пункт, подпись группы `{ group: "Сортировка" }`, черта `"divider"` или пусто: условие пишите прямо в списке, `canEdit && { … }`. */
export type MenuItem = MenuAction | MenuGroup | "divider" | false | null | undefined;

export interface MenuProps extends Base<HTMLDivElement> {
  /** Своя кнопка, открывающая меню: `Button` с подписью или `IconButton` с другим значком. @default серый значок «…» с подписью `label` */
  trigger?: ReactElement;
  /** Подпись значка «…», когда своей кнопки нет: «Действия с заявкой». Её видно в подсказке и читает диктор. @default "Ещё" */
  label?: string;
  /** Пункты: действия, подписи групп, черта, удаление */
  items: readonly MenuItem[];
  /** По какому краю кнопки встаёт меню. @default `"end"` у `IconButton`, иначе `"start"` */
  align?: "start" | "end";
}

/** Меню действий по кнопке. Закрывается после выбора. Без `trigger` открывается серым значком «…»: `<Menu label="Действия с заявкой" items={[…]} />`. */
export function Menu(props: MenuProps) {
  return <PlacedMenu {...props} />;
}

/** Где встаёт меню: под кнопкой или справа от неё по её середине, и отступ от кнопки. */
interface Placement {
  side?: "bottom" | "right";
  sideOffset?: number;
}

/** `Menu` со стороной и отступом от кнопки. @internal */
export function PlacedMenu({ label = "Ещё", trigger = <IconButton icon="ellipsis" label={label} />, items, align, side = "bottom", sideOffset = 8, className, style, id, ref }: MenuProps & Placement) {
  const [busy, run] = useBusy();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const shown = tidy(items);
  // Под заголовком меню встаёт по левому краю кнопок: по правому краю «…» оно вылезало бы за панель
  const row = useContext(HeadingRow);
  const under = align === undefined && side === "bottom" && row?.current?.contains(button.current) ? row : null;
  const showsBusy = trigger.type === IconButton || trigger.type === Button;

  const select = (item: MenuAction) => {
    // Фокус на кнопку до действия: откройся им окно, по закрытии фокус вернётся сюда
    button.current?.focus({ preventScroll: true });
    if (item.onSelect) void run(() => item.onSelect!());
  };

  return (
    <BaseMenu.Root modal={false} open={open && !busy} onOpenChange={(next) => setOpen(next && !busy)}>
      <BaseMenu.Trigger
        ref={button}
        render={busy && showsBusy ? cloneElement(trigger, { busy } as object) : trigger}
        disabled={Boolean((trigger.props as { disabled?: boolean }).disabled)}
      />
      <BaseMenu.Portal className="pui-portal">
        <BaseMenu.Positioner
          className="pui-positioner"
          positionMethod="fixed"
          side={side}
          sideOffset={sideOffset}
          collisionPadding={popupPadding()}
          anchor={under ?? undefined}
          align={side === "right" ? "center" : (align ?? (!under && trigger.type === IconButton ? "end" : "start"))}
        >
          <BaseMenu.Popup ref={ref} id={id} className={cx("pui-popup pui-menu", className)} style={style}>
            <MenuList items={shown} onSelect={select} />
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

type Shown = MenuAction | MenuGroup | "divider";

const isGroup = (item: Shown): item is MenuGroup => typeof item === "object" && "group" in item;

/** Пункты, подписи групп и черты меню. Подпись с пунктами после неё до черты или следующей подписи это одна группа: диктор читает подпись, стрелки её пропускают. @internal */
export function MenuList({ items, onSelect }: { items: readonly Shown[]; onSelect: (item: MenuAction) => void }) {
  const out: ReactNode[] = [];
  for (let i = 0; i < items.length; ) {
    const item = items[i]!;
    if (item === "divider") {
      out.push(<div key={i} className="pui-menu-divider" role="separator" />);
      i += 1;
    } else if (isGroup(item)) {
      const at = i;
      const members: MenuAction[] = [];
      for (i += 1; i < items.length && items[i] !== "divider" && !isGroup(items[i]!); i += 1) members.push(items[i] as MenuAction);
      out.push(
        <BaseMenu.Group key={at} className="pui-menu-group">
          <BaseMenu.GroupLabel className="pui-menu-group-label">{item.group}</BaseMenu.GroupLabel>
          {members.map((member, j) => (
            <Item key={j} item={member} onSelect={() => onSelect(member)} />
          ))}
        </BaseMenu.Group>
      );
    } else {
      out.push(<Item key={i} item={item} onSelect={() => onSelect(item)} />);
      i += 1;
    }
  }
  return out;
}

function Item({ item, onSelect }: { item: MenuAction; onSelect: () => void }) {
  const { label, icon, start, description, danger, disabled, checked, end, render } = item;
  const className = cx("pui-menu-item", danger && "pui-menu-item-red", description && "pui-menu-item-tall");
  const content = (
    <>
      {start !== undefined ? <span className="pui-menu-start">{start}</span> : icon && <Icon name={icon} />}
      <span className="pui-menu-text">
        <span className="pui-menu-label">{label}</span>
        {description && <span className="pui-menu-description">{description}</span>}
      </span>
      {end !== undefined && <span className="pui-menu-end">{end}</span>}
      {checked && <Icon name="check" className="pui-menu-check" />}
    </>
  );
  if (render && !disabled) {
    return (
      <BaseMenu.LinkItem className={className} label={label} render={render} closeOnClick onClick={onSelect}>
        {content}
      </BaseMenu.LinkItem>
    );
  }
  const setting = checked === undefined ? {} : { role: "menuitemcheckbox", "aria-checked": checked };
  return (
    <BaseMenu.Item {...setting} className={className} label={label} disabled={disabled} onClick={onSelect}>
      {content}
    </BaseMenu.Item>
  );
}

/** Убрать пустые пункты, подписи без пунктов под ними и черты, которым после этого нечего разделять. @internal */
export function tidy(items: readonly MenuItem[]): Shown[] {
  const shown: Shown[] = [];
  const last = () => shown[shown.length - 1];
  for (const item of items) {
    if (!item) continue;
    if (item === "divider" || isGroup(item)) while (shown.length && isGroup(last()!)) shown.pop();
    if (item === "divider" && (shown.length === 0 || last() === "divider")) continue;
    shown.push(item);
  }
  while (shown.length && (last() === "divider" || isGroup(last()!))) shown.pop();
  return shown;
}
