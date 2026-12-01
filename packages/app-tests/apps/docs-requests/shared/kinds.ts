/** Типы заявок и статусы: их читают и функции, и экраны. */
export const KINDS: Record<string, string> = { vacation: "Отпуск", dayoff: "Отгул", remote: "Удалённая работа" };

export const STATUSES: Record<string, string> = {
  new: "Ждёт решения",
  approved: "Согласована",
  rejected: "Отклонена",
  canceled: "Отозвана",
};
