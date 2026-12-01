import { useEffect, useState } from "react";
import { useAction } from "@pachca/app-react";
import { api } from "../_generated/api";

export function Photo() {
  const me = useAction(api.people.me);
  const [user, setUser] = useState<{ name: string; photo: string | null }>();
  useEffect(() => void me({}).then(setUser, () => setUser(undefined)), [me]);
  return user?.photo ? <img src={user.photo} alt={user.name} width={40} height={40} /> : null;
}
