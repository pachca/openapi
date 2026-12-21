import { useQuery } from "@pachca/app-react";
import { Sheet, Steps, type NotificationItem, type StepItem } from "@pachca/app-react/ui";
import type { Id } from "@pachca/app-sdk";
import { api } from "../../_generated/api";
import { periodName } from "../../shared/shifts";

export type Call = NonNullable<ReturnType<typeof useQuery<typeof api.calls.latest>>>;
type Swap = NonNullable<ReturnType<typeof useQuery<typeof api.swaps.open>>>[number];

/** 14:02 по часам сотрудника. */
const time = (at: number) => new Date(at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
/** Метка для `Steps`: ГГГГ-ММ-ДДTЧЧ:ММ по часам сотрудника. */
const stamp = (at: number) => {
  const d = new Date(at - new Date(at).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};

type Sources = {
  call: Call | null | undefined;
  swaps: Swap[] | undefined;
  me: string;
  onCall: () => void;
  onShift: (id: Id<"shifts">) => void;
};

/**
 * Что ждёт внимания команды: последний вызов и его ход, просьбы о замене. Всё это
 * уходит в «Уведомления» в шапке, а не плашками над графиком: на экране со строкой фильтров только фильтры и сам график.
 */
export function alertsOf({ call, swaps, me, onCall, onShift }: Sources): NotificationItem[] | undefined {
  if (call === undefined || swaps === undefined) return undefined;
  const items: NotificationItem[] = [];
  if (call) {
    const what = `${call.by.name}: ${call.reason}`;
    if (call.state === "waiting") items.push({ id: "call", icon: "bell", tone: "yellow", title: `Вызов ждёт ответа: ${call.duty.name}`, text: what, time: time(call.at), onOpen: onCall });
    else if (call.state === "escalated")
      items.push({ id: "call", icon: "bell", tone: "red", title: call.backup ? `Вызов ушёл резервному: ${call.backup.name}` : "Дежурный не ответил на вызов", text: what, time: time(call.at), onOpen: onCall });
    else items.push({ id: "call", icon: "circle-check", tone: "green", title: `Вызов принят: ${call.takenBy}`, text: what, time: time(call.takenAt ?? call.at), onOpen: onCall });
  }
  for (const swap of swaps) {
    const own = swap.userId === me;
    items.push({
      id: `swap-${swap._id}`,
      icon: "refresh-cw",
      tone: "yellow",
      title: own ? `Вы ищете замену: ${periodName(swap.from, swap.to)}` : `${swap.name} ищет замену: ${periodName(swap.from, swap.to)}`,
      text: own ? "Коллеги по команде видят просьбу. Отозвать её можно в дежурстве" : swap.reason,
      onOpen: () => onShift(swap.shift),
    });
  }
  return items;
}

/** Вызов по шагам: кто позвал, ответил ли дежурный, ушёл ли вызов резервному. */
export function CallSheet({ call, onClose }: { call: Call; onClose: () => void }) {
  const byBackup = call.state === "taken" && call.takenByBackup;
  const dutyStep: StepItem =
    call.state === "waiting"
      ? { title: "Дежурный", person: call.duty, state: "current", stateLabel: "Ждём ответа", note: call.escalatesAt && `Без ответа в ${time(call.escalatesAt)} вызов уйдёт резервному` }
      : call.state === "taken" && !byBackup
        ? { title: "Дежурный", person: call.duty, state: "done", stateLabel: "На связи", date: stamp(call.takenAt!) }
        : { title: "Дежурный", person: call.duty, state: "rejected", stateLabel: "Нет ответа", note: "15 минут без ответа" };
  const backupStep: StepItem | undefined =
    call.backup &&
    (call.state === "escalated"
      ? { title: "Резервный", person: call.backup, state: "current", stateLabel: "Ждём ответа", date: stamp(call.escalatedAt!) }
      : byBackup
        ? { title: "Резервный", person: call.backup, state: "done", stateLabel: "На связи", date: stamp(call.takenAt!) }
        : { title: "Резервный", person: call.backup, state: call.state === "taken" ? "skipped" : "waiting", stateLabel: call.state === "taken" ? "Не понадобился" : "В резерве" });
  return (
    <Sheet title="Вызов" description={new Date(call.at).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} heading={call.reason} onClose={onClose}>
      <Steps
        ariaLabel="Ход вызова"
        kind="process"
        items={[{ title: "Вызов", person: call.by, state: "done", stateLabel: "Отправлен", date: stamp(call.at) }, dutyStep, ...(backupStep ? [backupStep] : [])]}
      />
    </Sheet>
  );
}
