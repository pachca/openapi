import { useEffect, useLayoutEffect, type ReactNode } from "react";
import type { Base } from "./internal/base.js";
import { cx } from "./internal/cx.js";
import { PlaceContext } from "./internal/place.js";
import { useOwnRef } from "./internal/refs.js";
import { warnOnce } from "./internal/warn.js";
import { Text } from "./Text.js";

export interface ToolbarProps extends Base<HTMLDivElement> {
  /** Сколько записей показано, первым слева и насыщеннее: `"24 заявки"`, с учётом фильтров. Из данных подпись собирает `plural(rows.length, "заявка", "заявки", "заявок")`. Если считать нечего, подпись к переключателю справа: `"Переговорка"`. В узком окне занимает свою строку */
  count?: ReactNode;
  /** Фильтры слева, после `count`: `Select`, `MultiSelect` и `PeopleSelect` здесь сами становятся фильтрами, текстом со стрелкой без обводки. `Segments` чипами кладите прямо сюда, без обёрток: чипы переносятся на ряды в своём месте, а `actions` остаются справа в первой строке */
  children?: ReactNode;
  /** Справа: `Segments` в рамке, когда слева есть число записей или фильтры, даже если других фильтров нет, и редкие кнопки. Главная кнопка экрана стоит не здесь, а в шапке, в `actions` у `Page`. В узком окне переходят на новую строку. Одна вещь (переключатель, кнопка, значок, `Menu`) остаётся в первой строке: фильтры переносятся рядом с ней. Переключатель уже 700 стоит в строке с `count` или, если рядом тесно, под ним, кнопка уже 512 в строке с `count` */
  actions?: ReactNode;
}

/**
 * Строка над списком или таблицей: число записей и фильтры слева, переключатель в рамке и кнопки справа. Первая на экране остаётся наверху, пока список
 * прокручивается. Поиск в строку не ставят, и в строку внутри `Card` тоже: поиск раздела стоит в шапке (`search` у `Page` или `head` у `SearchInput`), а поиск по
 * карточке прямо в `Card`.
 *
 * ```tsx
 * <Toolbar count="24 заявки" actions={<Segments hideLabel label="Вид" value={view} onChange={setView} options={{ list: "Список", board: "Доска" }} />}>
 *   <Select label="Отдел" allLabel="Все отделы" value={team} onChange={setTeam} options={TEAMS} />
 * </Toolbar>
 * ```
 */
export function Toolbar({ count, children, actions, className, ref, ...rest }: ToolbarProps) {
  const [own, attach] = useOwnRef(ref);
  const counted = count !== undefined && count !== null && count !== false && count !== "";
  const shown = counted || !!children || !!actions;
  // Липкая строка сообщает экрану свою высоту: липкие заголовки ниже (меню Sidebar) прилипают под ней, а не за ней,
  // а фокус и прокрутка к блоку не прячут его под строкой. Пишет в прокрутку внешнего экрана, и когда строка стоит во вложенном.
  // Липкая ли она, решает CSS по месту (первая в колонке): блок, вставленный выше или убранный, это меняет, поэтому проверка
  // повторяется при смене соседей. Нелипкая строка чужое значение не трогает
  useLayoutEffect(() => {
    const toolbar = own.current;
    const body = toolbar?.closest<HTMLElement>(".pui-page:not(.pui-page-inside) > .pui-page-body");
    if (!toolbar || !body || typeof ResizeObserver === "undefined") return;
    let mine = false;
    const measure = () => {
      if (getComputedStyle(toolbar).position === "sticky") {
        body.style.setProperty("--pui-sticky-top", `${toolbar.offsetHeight}px`);
        mine = true;
      } else if (mine) {
        body.style.removeProperty("--pui-sticky-top");
        mine = false;
      }
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(toolbar);
    const neighbours = typeof MutationObserver === "undefined" ? undefined : new MutationObserver(measure);
    for (const column of new Set([toolbar.parentElement, toolbar.closest(".pui-page-inside")?.parentElement])) if (column) neighbours?.observe(column, { childList: true });
    return () => {
      resize.disconnect();
      neighbours?.disconnect();
      if (mine) body.style.removeProperty("--pui-sticky-top");
    };
  }, [own, shown]);
  // Фильтры в строке одного вида: рядом с выпадающим списком сегменты и чипы тоже становятся выпадающими
  useEffect(() => {
    const start = own.current?.querySelector(":scope > .pui-toolbar-start");
    if (start?.querySelector(".pui-field-filter") && start.querySelector(".pui-segments"))
      warnOnce("Toolbar: в строке фильтров и выпадающий список, и `Segments`. Когда есть хоть один выпадающий фильтр, все фильтры выпадающие: `Select` или `MultiSelect` вместо `Segments`. Переключатель вида (`Segments` в `actions`) это не фильтр");
  });
  if (!shown) return null; // ни фильтров, ни кнопок по роли: пустая строка оставила бы отступ
  return (
    <div {...rest} ref={attach} className={cx("pui-toolbar", className)}>
      {(counted || children) && (
        <div className="pui-toolbar-start">
          {counted && <Text>{count}</Text>}
          <PlaceContext value="filters">{children}</PlaceContext>
        </div>
      )}
      {actions && <div className="pui-toolbar-actions">{actions}</div>}
    </div>
  );
}
