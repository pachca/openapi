import { useMutation, useQuery } from "@pachca/app-react";
import { Card, Select, SettingsRow, Skeleton, Switch, toast } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

const HOURS = [7, 8, 9, 10, 11, 12].map((hour) => ({ value: String(hour), label: `${hour}:00` }));
const REASONS: Record<string, string> = {
  disabled: "Вы отключили сводку в личных настройках Пачки. Включить её можно там же.",
  consent_required: "Вы отозвали доступ приложения к своим данным. Включите сводку ещё раз, и Пачка попросит разрешение.",
  access_changed: "Приложение вам закрывали, поэтому сводка остановилась. Включите её ещё раз.",
};

/** Личная сводка: сотрудник сам включает её и выбирает час. */
export function Digest() {
  const digest = useQuery(api.digest.mine);
  const turnOn = useMutation(api.digest.turnOn);
  const turnOff = useMutation(api.digest.turnOff);
  if (!digest) return <Skeleton />;

  const { on, hour, reason } = digest;
  const save = async (next: boolean, at: number) => {
    if (next) await turnOn({ hour: at, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    else await turnOff({});
    toast("Изменения сохранены", { tone: "success" });
  };
  return (
    <Card title="Утренняя сводка">
      <SettingsRow
        title="Присылать мои напоминания"
        description={(reason && REASONS[reason]) ?? "По будням бот пишет вам лично: что просрочено и что на сегодня"}
      >
        <Switch label="Присылать мои напоминания" hideLabel checked={on} onChange={(next) => save(next, hour)} />
      </SettingsRow>
      {on && (
        <SettingsRow title="Во сколько">
          <Select label="Во сколько" hideLabel value={String(hour)} onChange={(at) => save(true, Number(at))} options={HOURS} />
        </SettingsRow>
      )}
    </Card>
  );
}
