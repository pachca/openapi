import { Avatar } from "../Avatar.js";
import { plain, type ChoiceItem } from "./choice.js";

/** Сотрудник в списке выбора. */
export interface PersonOption {
  /** Id сотрудника в Пачке, строкой */
  id: string;
  /** Имя и фамилия: по ним ищут, из них буквы аватара */
  name: string;
  /** Адрес фото, отдаёт его ваше приложение */
  avatar?: string | null;
  /** Вторая строка: должность или отдел. По ней тоже ищут */
  description?: string | null;
  /** Видно, но не выбрать */
  disabled?: boolean;
  /** В сети: точка на аватаре в списке и в выбранном, как в Пачке */
  presence?: "online" | "away" | "offline";
}

/** Сотрудники строками списка: фото слева, поиск и по имени, и по должности. */
export const toPeople = (people: readonly PersonOption[] | undefined): readonly ChoiceItem[] | undefined =>
  people?.map(({ id, name, avatar, description, disabled, presence }) => ({
    value: id,
    label: name,
    description: description ?? undefined,
    disabled,
    search: plain(`${name} ${description ?? ""}`),
    start: <Avatar name={name} src={avatar} size={20} presence={presence} decorative />,
  }));

/** Сотрудника нет в списке: удалён или список урезан. */
export const unknownPerson = (): string => "Нет в списке";
