/** Имя для людей: у приглашённого, который ещё не вошёл, имени нет, остаётся ник. */
export const fullName = (user: { firstName: string | null; lastName: string | null; nickname: string }): string =>
  [user.firstName, user.lastName].filter(Boolean).join(" ") || user.nickname;

/** Кого можно назначить согласующим: действующего сотрудника, не гостя и не бота. */
export const canApprove = (user: { bot: boolean; suspended: boolean; role: string | null }): boolean =>
  !user.bot && !user.suspended && user.role !== "guest" && user.role !== "multi_guest";
