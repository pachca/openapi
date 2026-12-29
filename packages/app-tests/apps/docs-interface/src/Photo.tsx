import { useEffect, useState } from "react";
import { useAction } from "@pachca/app-react";
import { Avatar } from "@pachca/app-react/ui";
import { api } from "../_generated/api";

export function Photo() {
  const me = useAction(api.people.me);
  const [user, setUser] = useState<{ name: string; photo: string | null }>();
  useEffect(() => void me({}).match(setUser, () => setUser(undefined)), [me]);
  // Без фото Avatar рисует инициалы
  return user ? <Avatar name={user.name} src={user.photo} /> : null;
}
