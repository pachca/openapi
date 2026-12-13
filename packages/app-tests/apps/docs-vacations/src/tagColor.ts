// Палитра тегов Пачки. API отдаёт у тега только название, поэтому цвет выбирается по нему:
// у одного тега он всегда один, но не обязательно тот же, что в Пачке.
const COLORS = ["#F5317F", "#FFA84F", "#54D169", "#39D7B9", "#029CF5", "#1270E3", "#8739E5", "#B122E5", "#E83A30", "#E86830", "#C67D53", "#E88C30", "#E6D739", "#A0DF31", "#30C9E8"];

export const tagColor = (name: string): string => COLORS[[...name].reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0, 0) % COLORS.length]!;
