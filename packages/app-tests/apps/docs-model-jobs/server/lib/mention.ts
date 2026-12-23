const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LETTER = "[\\p{L}\\p{N}_-]"; // то, что продолжает ник

/** Позвали ли бота по имени или нику. Целым словом: @analyst_dev это не @analyst. Упоминание внутри кода не считается. */
export function isMentioned(content: string, bot: { firstName: string | null; nickname: string }): boolean {
  const names = [bot.firstName, bot.nickname].filter((name) => !!name).map((name) => escape(name!));
  const text = content.replace(/`{3}[\s\S]*?`{3}/g, " ").replace(/`[^`\n]*`/g, " ");
  return new RegExp(`(?<![\\p{L}\\p{N}_])@(?:${names.join("|")})(?!${LETTER}|\\.${LETTER})`, "u").test(text);
}
