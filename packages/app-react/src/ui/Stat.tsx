import type { ReactElement, ReactNode } from "react";
import { AvatarGroup, type AvatarGroupPerson } from "./AvatarGroup.js";
import { Icon } from "./Icon.js";
import { Progress } from "./Progress.js";
import { Sparkline } from "./Sparkline.js";
import type { Base } from "./internal/base.js";
import { useBusy } from "./internal/busy.js";
import { tonesOf, type ChartTone } from "./internal/chart.js";
import { cx } from "./internal/cx.js";
import { isEmpty } from "./internal/empty.js";
import { Info } from "./internal/info.js";
import { Open } from "./internal/open.js";

export interface StatProgress {
  /** Сколько уже есть */
  value: number;
  /** Сколько всего */
  max: number;
  /** Деления вместо сплошной полосы, как у `Progress`: «6 из 9» */
  segments?: boolean;
  /** Цвет полосы, как у `Progress`: `red` у просроченного */
  tone?: "red" | "yellow" | "green";
}

export interface StatPart {
  /** Название части: «В работе» */
  label: string;
  /** Сколько в ней */
  value: number;
  /** Цвет части, как у колонки доски. По умолчанию по порядку */
  tone?: ChartTone;
}

export interface StatGoal {
  /** Сколько уже есть */
  value: number;
  /** Сколько нужно */
  max: number;
  /** Цвет кольца. @default "blue" */
  tone?: ChartTone;
  /** `ring` кольцо с процентом внутри, `half` полукруг-шкала с процентом под дугой. @default "ring" */
  shape?: "ring" | "half";
}

export interface StatChange {
  /** На сколько процентов изменилось значение: `12` или `-3,5`. `null`, когда сравнить не с чем: строка скажет «Мало данных для сравнения» */
  value: number | null;
  /** С чем сравнивают. @default "к прошлому периоду" */
  label?: string;
  /** Какое изменение хорошее. С `"up"` рост зелёный, а падение красное, с `"down"` наоборот: ошибки, отказы, время ответа. Без него строка серая: у числа вызовов хорошей стороны нет */
  better?: "up" | "down";
}

export interface StatProps extends Base<HTMLDivElement> {
  /** Что измеряется */
  label: string;
  /** Значение. Число получает разряды: 12 500. `undefined` это загрузка: на месте числа и графика заготовка. Пустое (`null`, `""`, `false`) показано как «—». С `parts` без него стоит их сумма */
  value?: ReactNode;
  /** Из чего складывается целое: кольцо справа от числа и под ним части с числами. Задачи по этапам, заявки по статусам. Пока данных нет (`undefined`), кольцо пустое */
  parts?: readonly StatPart[] | null;
  /** Как показать `parts`: `ring` кольцом справа от числа, `bar` одной полосой под числом, поделённой на части. @default "ring" */
  partsAs?: "ring" | "bar";
  /** Сколько сделано от цели: кольцо справа от числа с процентом внутри. «1 285 из 1 800» */
  goal?: StatGoal;
  /** Кто участвует: аватары справа от числа, остальные числом «+3». Задачи команды, участники опроса. Вместе с кольцом не ставится */
  people?: readonly AvatarGroupPerson[];
  /** Серая подпись справа от значения: «0,2% вызовов». Когда рядом не помещается, встаёт строкой под ним, видна целиком */
  aside?: ReactNode;
  /** Пояснение под значением: «на 12% больше, чем в ноябре» */
  hint?: ReactNode;
  /** Полоса выполнения под значением */
  progress?: StatProgress;
  /** Как менялось значение столбиками во всю ширину под числом, как `trend`, но отдельными днями или неделями: последний (сейчас) ярче. Шкала от нуля, значения слышит диктор */
  bars?: readonly (number | null)[];
  /** Цвет столбиков. @default "blue" */
  barsTone?: ChartTone;
  /** Где стоит график `trend` или `bars`: `below` под числом во всю ширину, `side` справа от числа, плашка тогда ниже и плотнее. @default "below" */
  chartPlace?: "below" | "side";
  /** Как менялось значение: линия во всю ширину под числом, шкала от нуля */
  trend?: readonly (number | null)[];
  /** Цвет линии. @default "blue" */
  trendTone?: ChartTone;
  /** Изменение к прошлому периоду последней строкой: «↗ +12% к прошлому периоду». Знак и стрелку ставит компонент */
  change?: StatChange;
  /** Пояснение за значком «i» в углу: что это за показатель и как его читать. Открывается наведением, нажатием и с клавиатуры. Строка текста показана подсказкой, несколько абзацев разметкой светлой панелью */
  info?: ReactNode;
  /** Нажатие на показатель: открыть, где он расписан. Нажимается вся плашка */
  onClick?: () => unknown;
  /** Ссылка роутера вместо `onClick`: `render={<Link to="/errors" />}` */
  render?: ReactElement;
}

const number = (value: number) => Math.abs(value).toLocaleString("ru-RU", { maximumFractionDigits: 1 });

// Строка изменения, как под показателем в Пачке: стрелка, знак, процент и с чем сравнивают
function Change({ value, label = "к прошлому периоду", better }: StatChange) {
  if (value === null) return <div className="pui-stat-change">Мало данных для сравнения</div>;
  if (value === 0) return <div className="pui-stat-change">0% {label}</div>;
  const good = better ? value > 0 === (better === "up") : undefined;
  return (
    <div className={cx("pui-stat-change", good !== undefined && (good ? "pui-stat-change-good" : "pui-stat-change-bad"))}>
      <Icon name={value > 0 ? "arrow-up-right" : "arrow-down-right"} size={14} />
      <span>
        {value > 0 ? "+" : "−"}
        {number(value)}% {label}
        {good !== undefined && <span className="pui-hidden">{good ? ", это лучше" : ", это хуже"}</span>}
      </span>
    </div>
  );
}

/**
 * Показатель: название, крупное значение с подписью и один мини-график своего вида: линия (`trend`), столбики (`bars`), полоса или
 * деления (`progress`), части целого кольцом или полосой (`parts`), кольцо цели (`goal`). Внизу строка «к прошлому периоду».
 * Несколько ставьте в `Grid`: числа, низ графиков и нижние строки у них стоят на одной линии, какими бы ни были виды.
 */
export function Stat(props: StatProps) {
  const { label, value, parts, partsAs = "ring", goal, people, bars, barsTone = "blue", chartPlace = "below", aside: note, hint, progress, trend, trendTone = "blue", change, info, onClick, render, className, ...rest } = props;
  const [busy, run] = useBusy();
  const opens = !!(onClick || render);
  // Загрузка: значение передали, но его ещё нет. График тогда узнаём по переданным свойствам и держим под него место
  const given = (key: keyof StatProps) => Object.hasOwn(props, key);
  const waits = given("value") ? value === undefined : given("parts") && parts === undefined;
  if (waits) {
    const beside = given("goal") || given("people") || (given("parts") && partsAs !== "bar") || (chartPlace === "side" && (given("bars") || given("trend")));
    const under = given("progress") || (given("parts") && partsAs === "bar") || (chartPlace !== "side" && (given("bars") || given("trend")));
    const number = <div className="pui-stat-value pui-stat-wait" />;
    return (
      <div {...rest} className={cx("pui-stat", className)} aria-busy="true">
        <div className="pui-stat-label">{label}</div>
        {beside ? (
          <div className="pui-stat-main">
            {number}
            <span className="pui-stat-side pui-stat-wait-chart" />
          </div>
        ) : (
          number
        )}
        {under && <div className="pui-stat-chart pui-stat-wait-chart" />}
        {given("change") && <div className="pui-stat-change pui-stat-wait-line" />}
        <span className="pui-hidden">Загрузка</span>
        {!isEmpty(info) && <Info label={label} className="pui-stat-info">{info}</Info>}
      </div>
    );
  }
  const split = parts?.filter((part) => part.value > 0) ?? [];
  const tones = tonesOf("Stat", (parts ?? []).map((part) => part.tone));
  // Без своего значения показатель из частей показывает их сумму
  const main = value === undefined && parts ? parts.reduce((sum, part) => sum + part.value, 0) : value;
  const shown = <div className="pui-stat-value">{isEmpty(main) ? "—" : typeof main === "number" ? main.toLocaleString("ru-RU") : main}</div>;
  const figure = isEmpty(note) ? (
    shown
  ) : (
    <div className="pui-stat-figure">
      {shown}
      <span className="pui-stat-note">{note}</span>
    </div>
  );
  const bar = parts !== undefined && partsAs === "bar";
  // Линия и столбики стоят под числом или справа от него, кольца всегда справа
  const history = bars ? <MiniBars label={label} values={bars} tone={barsTone} /> : trend ? <Sparkline ariaLabel={label} values={trend} tone={trendTone} height={40} fromZero /> : null;
  const aside = chartPlace === "side" && history;
  const side = goal ? (
    <GoalRing label={label} {...goal} />
  ) : parts !== undefined && !bar ? (
    <PartsRing parts={parts ?? []} tones={tones} />
  ) : aside ? (
    <span className="pui-stat-side">{history}</span>
  ) : people?.length ? (
    <AvatarGroup className="pui-stat-people" people={people} size={28} />
  ) : null;
  const below = (history && !aside) || progress || bar;
  return (
    <div {...rest} className={cx("pui-stat", opens && "pui-stat-opens", className)}>
      <div className="pui-stat-label">
        {opens ? (
          <Open busy={busy} onOpen={onClick && (() => void run(onClick))} render={render} className="pui-stat-open">
            {label}
          </Open>
        ) : (
          label
        )}
      </div>
      {/* Справа от числа кольцо или график: число стоит у верха строки, как у соседних показателей */}
      {side ? (
        <div className="pui-stat-main">
          {figure}
          {side}
        </div>
      ) : (
        figure
      )}
      {/* Зона графика одной высоты у всех показателей: в ряду плашек низ графиков стоит на одной линии */}
      {below && (
        <div className="pui-stat-chart">
          {!aside && history}
          {progress && <Progress value={progress.value} max={progress.max} segments={progress.segments} tone={progress.tone} ariaLabel={label} />}
          {bar && (
            <span className="pui-stat-split" aria-hidden="true">
              {split.map((part) => (
                <span key={part.label} className={`pui-chart-${tones[parts!.indexOf(part)]}`} style={{ flexGrow: part.value }} />
              ))}
            </span>
          )}
        </div>
      )}
      {parts && parts.length > 0 && (
        <ul className="pui-stat-legend">
          {parts.map((part, i) => (
            <li key={part.label}>
              <i className={`pui-chart-${tones[i]}`} />
              <span>{part.label}</span>
              <b>{part.value.toLocaleString("ru-RU")}</b>
            </li>
          ))}
        </ul>
      )}
      {hint && <div className="pui-stat-hint">{hint}</div>}
      {change && <Change {...change} />}
      {!isEmpty(info) && <Info label={label} className="pui-stat-info">{info}</Info>}
    </div>
  );
}

// Длина окружности 100: доля части сразу длина её дуги
const R = 15.9155;

/** Кольцо частей справа от числа: дуги по долям, между ними зазор. Числа частей стоят в легенде под ним. */
function PartsRing({ parts, tones }: { parts: readonly StatPart[]; tones: readonly ChartTone[] }) {
  const total = parts.reduce((sum, part) => sum + Math.max(part.value, 0), 0);
  const gap = parts.filter((part) => part.value > 0).length > 1 ? 2 : 0;
  let start = 0;
  return (
    <span className="pui-stat-ring" aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <circle className="pui-stat-ring-track" cx="18" cy="18" r={R} />
        {total > 0 &&
          parts.map((part, i) => {
            if (part.value <= 0) return null;
            const length = (part.value / total) * 100;
            const arc = <circle key={part.label} className={`pui-stat-ring-arc pui-chart-${tones[i]}`} cx="18" cy="18" r={R} strokeDasharray={`${Math.max(0.5, length - gap)} 100`} strokeDashoffset={-(start + gap / 2)} />;
            start += length;
            return arc;
          })}
      </svg>
    </span>
  );
}

/** Кольцо цели справа от числа: дуга по доле сделанного и процент внутри. */
function GoalRing({ label, value, max, tone = "blue", shape = "ring" }: StatGoal & { label: string }) {
  const share = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const percent = Math.round(share * 100);
  // Полукруг радиуса 16: длина дуги π·16
  const half = Math.PI * 16;
  if (shape === "half")
    return (
      <span className={cx("pui-stat-ring", "pui-stat-half", `pui-chart-${tone}`)} role="img" aria-label={`${label}: ${percent}% от цели`}>
        <svg viewBox="0 0 36 20">
          <path className="pui-stat-ring-track pui-stat-ring-round" d="M2 18A16 16 0 0 1 34 18" />
          {share > 0 && <path className="pui-stat-ring-arc pui-stat-ring-round" d="M2 18A16 16 0 0 1 34 18" strokeDasharray={`${share * half} ${half}`} />}
        </svg>
        <b>{percent}%</b>
      </span>
    );
  return (
    <span className={cx("pui-stat-ring", `pui-chart-${tone}`)} role="img" aria-label={`${label}: ${percent}% от цели`}>
      <svg viewBox="0 0 36 36">
        <circle className="pui-stat-ring-track" cx="18" cy="18" r={R} />
        {share > 0 && <circle className="pui-stat-ring-arc pui-stat-ring-round" cx="18" cy="18" r={R} strokeDasharray={`${share * 100} 100`} />}
      </svg>
      <b>{percent}%</b>
    </span>
  );
}

/** Столбики показателя под числом: высота от наибольшего, прошлые бледнее, последний в полный цвет. */
function MiniBars({ label, values, tone }: { label: string; values: readonly (number | null)[]; tone: ChartTone }) {
  const top = Math.max(0, ...values.map((value) => value ?? 0));
  const spoken = values.map((value) => (value === null ? "нет данных" : value.toLocaleString("ru-RU"))).join(", ");
  return (
    <span className={cx("pui-stat-bars", `pui-chart-${tone}`)} role="img" aria-label={`${label} по порядку: ${spoken}`}>
      {values.map((value, i) => (
        <span key={i} className="pui-stat-bar" data-last={i === values.length - 1 || undefined} style={{ height: `${top ? Math.max(6, ((value ?? 0) / top) * 100) : 6}%` }} />
      ))}
    </span>
  );
}
