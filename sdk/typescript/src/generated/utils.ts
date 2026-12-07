function snakeToCamel(str: string): string {
  const camel = str.replace(/[-_]([a-zA-Z])/g, (_, c) => c.toUpperCase());
  return camel.charAt(0).toLowerCase() + camel.slice(1);
}

function camelToSnake(str: string): string {
  return str
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

const RECORD_KEYS = new Set(["payload", "files", "manifest", "schema", "functions", "static", "source", "changes", "filters", "link_previews", "linkPreviews", "errors", "data"]);

/** Request fields that take any JSON: it goes out as it is. */
const FREE_FORM_KEYS = new Set(["manifest", "schema", "functions"]);

function deserializeArray(obj: unknown, mapItem: (item: unknown) => unknown): unknown {
  return Array.isArray(obj) ? obj.map(mapItem) : deserialize(obj);
}

function serializeArray(obj: unknown, mapItem: (item: unknown) => unknown): unknown {
  return Array.isArray(obj) ? obj.map(mapItem) : serialize(obj);
}

function deserializeRecordWith(obj: unknown, mapValue: (value: unknown) => unknown): unknown {
  if (obj !== null && typeof obj === "object" && !Array.isArray(obj)) {
    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, mapValue(v)]));
  }
  return deserialize(obj);
}

function serializeRecordWith(obj: unknown, mapValue: (value: unknown) => unknown): unknown {
  if (obj !== null && typeof obj === "object" && !Array.isArray(obj)) {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, mapValue(v)]),
    );
  }
  return serialize(obj);
}

export function deserialize(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(deserialize);
  if (obj !== null && typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => {
        const ck = snakeToCamel(k);
        return [ck, RECORD_KEYS.has(ck) ? deserializeRecordWith(v, deserialize) : deserialize(v)];
      }),
    );
  }
  return obj;
}

export function serialize(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(serialize);
  if (obj !== null && typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [camelToSnake(k), FREE_FORM_KEYS.has(k) ? v : RECORD_KEYS.has(k) ? serializeRecordWith(v, serialize) : serialize(v)]),
    );
  }
  return obj;
}

function deserializeWebhookEvent(obj: unknown): unknown {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return deserialize(obj);
  return Object.fromEntries(
    Object.entries(obj)
      .map(([k, v]) => {
        const ck = snakeToCamel(k);
        switch (ck) {
          case "id":
            return [ck, deserialize(v)];
          case "eventType":
            return [ck, deserialize(v)];
          case "payload":
            return [ck, deserialize(v)];
          case "createdAt":
            return [ck, deserialize(v)];
          default:
            return [ck, RECORD_KEYS.has(ck) ? deserializeRecordWith(v, deserialize) : deserialize(v)];
        }
      }),
  );
}

const TYPE_DESERIALIZERS: Record<string, (obj: unknown) => unknown> = {
  "WebhookEvent": deserializeWebhookEvent,
};

export function deserializeType(type: string, obj: unknown): unknown {
  return (TYPE_DESERIALIZERS[type] ?? deserialize)(obj);
}

export function serializeType(_type: string, obj: unknown): unknown {
  return serialize(obj);
}

/** A form body (`application/x-www-form-urlencoded`) from a serialized request: empty fields are left out. */
export function toFormBody(value: Record<string, unknown>): URLSearchParams {
  const form = new URLSearchParams();
  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined && item !== null) form.set(key, String(item));
  }
  return form;
}

const MAX_RETRIES = 3;
// Only the daily chat limit and the hour-long ban wait longer than a minute.
const MAX_RETRY_AFTER_MS = 60_000;
const RETRYABLE_5XX = new Set([500, 502, 503, 504]);
// A 5xx says nothing about whether the server already applied the request.
// These methods are safe to repeat. A retried POST or PATCH could apply
// twice: POST /messages would send the message again, and the API has no
// idempotency key. 429 is safe for any method: the request was rejected
// before it was processed.
const IDEMPOTENT_METHODS = new Set(["GET", "HEAD", "OPTIONS", "PUT", "DELETE"]);

// Retry-After is a minimum, not an estimate: waiting less lands the retry
// inside a window that is still closed. Jitter only upwards.
function jitter(delay: number): number {
  return delay * (1 + Math.random() * 0.25);
}

// A 504 with the code `timeout` is a search the server stopped because the
// query is too heavy: the same query would time out again, so it goes back
// to the caller at once. A 504 from a proxy has no such code and is retried.
// The body is read from a clone, so the caller can still read it.
async function isQueryTimeout(response: Response): Promise<boolean> {
  if (response.status !== 504) return false;
  try {
    const body = (await response.clone().json()) as { errors?: unknown } | null;
    const errors = body?.errors;
    return Array.isArray(errors) && errors.some((error) => (error as { code?: unknown } | null)?.code === "timeout");
  } catch {
    return false;
  }
}

export async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(input, init);
    if (response.status === 429 && attempt < MAX_RETRIES) {
      const header = response.headers.get("retry-after");
      const retryAfterMs = header ? Number(header) * 1000 : NaN;
      // A long pause is the daily chat limit or an hour-long ban. Retrying it
      // is pointless, and an early retry doubles the pause: hand the response
      // back so the caller can schedule the work itself.
      if (Number.isFinite(retryAfterMs) && retryAfterMs > MAX_RETRY_AFTER_MS) {
        return response;
      }
      const delay = Number.isFinite(retryAfterMs) ? retryAfterMs : 1000 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, jitter(delay)));
      continue;
    }
    if (
      RETRYABLE_5XX.has(response.status) &&
      IDEMPOTENT_METHODS.has(method) &&
      attempt < MAX_RETRIES &&
      !(await isQueryTimeout(response))
    ) {
      const delay = 1000 * (attempt + 1);
      await new Promise((r) => setTimeout(r, jitter(delay)));
      continue;
    }
    return response;
  }
}
