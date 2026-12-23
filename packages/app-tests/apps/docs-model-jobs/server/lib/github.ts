import { AppError, connection, type FetchInit, type FetchResponse } from "@pachca/app-sdk/server";
import type { Ctx } from "../../_generated/server";

/** Токен GITHUB_TOKEN выдан на один репозиторий: читать код и писать ревью. */
export const githubApi = connection({ host: "api.github.com", secret: "GITHUB_TOKEN", header: "Authorization", prefix: "Bearer " });
export const REPO = "romashka/shop";
const API = `https://api.github.com/repos/${REPO}` as const;
const MAX_TEXT = 60_000; // столько знаков файла или изменений прочитает модель

type Net = Ctx<{ fetch: [typeof githubApi] }>;
/** Что проверяют. Запрос на слияние и коммиты берутся из записи, модель их не выбирает. */
export interface Target {
  pr: number;
  sha: string;
  base: string;
}

async function call(ctx: Net, path: string, accept = "application/vnd.github+json", init?: FetchInit): Promise<FetchResponse> {
  const res = await ctx.fetch(`${API}${path}`, { ...init, headers: { accept, "user-agent": "pachca-app", "x-github-api-version": "2022-11-28" } });
  if (res.status === 404) throw new AppError("В репозитории такого нет", { code: "not_found", status: 404 });
  if (!res.ok) throw new Error(`GitHub ответил ${res.status}`);
  return res;
}

/** Начало ответа. Остальное не скачивается, поэтому большой файл не займёт память. */
async function start(res: FetchResponse): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += decoder.decode(value, { stream: true });
    if (text.length < MAX_TEXT) continue;
    await reader.cancel();
    return `${text.slice(0, MAX_TEXT)}\n[дальше обрезано]`;
  }
}

/** Путь внутри репозитория. С «..» адрес ушёл бы к другому репозиторию, поэтому такие части не проходят, а остальные кодируются. */
export function repoPath(path: string): string {
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new AppError("Путь пишут от корня репозитория, например src/cart.ts", { code: "bad_path" });
  }
  return parts.map(encodeURIComponent).join("/");
}

interface Pull {
  number: number;
  title: string;
  draft: boolean;
  updated_at: string;
  head: { sha: string };
  base: { sha: string };
}

/** Открытые запросы на слияние, которые меняли после этого времени, до 30. */
export async function recentPulls(ctx: Net, since: number) {
  const pulls = (await (await call(ctx, "/pulls?state=open&sort=updated&direction=desc&per_page=30")).json()) as Pull[];
  return pulls
    .filter((pull) => !pull.draft && Date.parse(pull.updated_at) >= since)
    .map(({ number, title, head, base }) => ({ pr: number, title, sha: head.sha, base: base.sha }));
}

/** Репозиторий глазами ревью: только один запрос на слияние и файлы его коммита. */
export function openRepo(ctx: Net, { pr, sha, base }: Target) {
  const marker = `<!-- pachca-app-review ${sha} -->`; // в комментарии её не видно
  return {
    changes: async () => start(await call(ctx, `/compare/${base}...${sha}`, "application/vnd.github.diff")),
    readFile: async (path: string) => start(await call(ctx, `/contents/${repoPath(path)}?ref=${sha}`, "application/vnd.github.raw+json")),
    async listFiles(dir: string) {
      const items = await (await call(ctx, `/contents/${dir && repoPath(dir)}?ref=${sha}`)).json();
      if (!Array.isArray(items)) throw new AppError("Это файл, а не папка", { code: "not_dir" });
      return (items as { path: string; type: string; size: number }[]).map(({ path, type, size }) => ({ path, type, size }));
    },
    /** Ревью этого коммита, если оно уже опубликовано. */
    async published(): Promise<string | null> {
      for (let page = 1; page <= 10; page++) {
        const reviews = (await (await call(ctx, `/pulls/${pr}/reviews?per_page=50&page=${page}`)).json()) as { body: string; html_url: string }[];
        const found = reviews.find((review) => review.body.includes(marker));
        if (found) return found.html_url;
        if (reviews.length < 50) return null;
      }
      return null;
    },
    async publish(text: string): Promise<string> {
      const body = JSON.stringify({ commit_id: sha, event: "COMMENT", body: `${text}\n\n${marker}` });
      const res = await call(ctx, `/pulls/${pr}/reviews`, undefined, { method: "POST", body });
      return ((await res.json()) as { html_url: string }).html_url;
    },
  };
}
