import { Select } from "@pachca/app-react/ui";
import { useTeam } from "../useTeam";

/**
 * Выбор команды в строке фильтров, слева: это отбор данных, а не вид. Он один на «График» и «Часы» и на обеих вкладках выглядит
 * одинаково, выпадающим списком: на «Часах» рядом стоит месяц, а фильтры в строке одного вида. Одной команде выбирать не из чего:
 * ничего не рисует.
 */
export function TeamFilter() {
  const { teams, team, pick } = useTeam();
  if (teams.length < 2) return null;
  return <Select label="Команда" searchable={teams.length > 20} value={String(team._id)} onChange={pick} options={teams.map((x) => ({ value: String(x._id), label: x.name }))} />;
}
