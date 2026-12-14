/** Пределы опроса: по ним поля не дают набрать лишнее, а сервер отказывает. */
export const LIMITS = { question: 255, description: 1000, explanation: 300, option: 100, options: 12, invited: 500, people: 2000, image: 5 * 1024 * 1024 } as const;

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
