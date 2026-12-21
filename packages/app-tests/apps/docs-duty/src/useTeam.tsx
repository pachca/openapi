import { createContext, use } from "react";
import type { Id } from "@pachca/app-sdk";

export type Team = { _id: Id<"teams">; name: string };

/** Команда, которую смотрят: одна на «График» и «Часы», выбирают её в строке фильтров. Панель дежурства открывают и график, и уведомления. */
export const TeamContext = createContext<{ teams: Team[]; team: Team; pick: (id: string) => void; coordinator: boolean; me: string; openShift: (id: Id<"shifts">) => void } | null>(null);
export const useTeam = () => use(TeamContext)!;
