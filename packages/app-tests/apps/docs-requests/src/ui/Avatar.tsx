const TONES = ["#5b7cfa", "#12a594", "#e5734f", "#9b6bdf", "#3b9edb", "#d4568c", "#c48a10", "#4f9d55"];

/** Кружок с инициалами: цвет зависит от имени, поэтому у сотрудника он везде один. */
export function Avatar({ name, size = 22 }: { name: string; size?: number }) {
  let sum = 0;
  for (const letter of name) sum = (sum * 41 + letter.charCodeAt(0)) % 4093;
  const initials = name.split(" ").map((word) => word[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span className="avatar" title={name} style={{ width: size, height: size, fontSize: size * 0.42, background: TONES[sum % TONES.length] }}>
      {initials}
    </span>
  );
}
