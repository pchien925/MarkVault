import { apiErrorMessage } from "./apiError";

/** Thrown by `api()`; `message` is ready to show the user. */
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/**
 * Browser-side fetch for our own `/api/*` routes: JSON in, `data` out, and
 * the server's `{ message }` surfaced as the error.
 */
export async function api<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: json === undefined ? headers : { "Content-Type": "application/json", ...headers },
    body: json === undefined ? rest.body : JSON.stringify(json),
  });
  const body = (await res.json().catch(() => null)) as { data?: T; message?: string } | null;
  if (!res.ok) {
    throw new HttpError(body?.message ?? apiErrorMessage("client.requestFailed", { status: res.status }), res.status);
  }
  return body?.data as T;
}
