import type { JobsApi } from "./jobs.js";
import type { ApiFromModules, InternalFromModules } from "./server.js";

export type { ApiFromModules, InternalFromModules, JobsApi };

/** Ссылки на функции без типов: `anyApi.tasks.list` это ссылка на `tasks.list`. В коде приложения берите `api` и `internal` из `_generated/api`. */
export const anyApi: unknown = (function path(parts: string[]): unknown {
  return new Proxy(Object.create(null), {
    get: (_, prop) => (prop === "_name" ? parts.join(".") : typeof prop === "string" ? path([...parts, prop]) : undefined),
  });
})([]);

/** Встроенные функции заданий `_jobs.get` и `_jobs.cancel`. В коде приложения это `api._jobs`. */
export const jobsApi = (anyApi as { _jobs: JobsApi })._jobs;
