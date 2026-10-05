import { toast as sonner, type ExternalToast } from "sonner";

/** Errors stay on screen longer than confirmations so they can be read. */
const ERROR_DURATION = 6000;

/** Message of anything thrown — `api()` throws `Error`s, but a `catch` gets `unknown`. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return String(err ?? "");
}

type PromiseMessages<T> = {
  loading: string;
  success: string | ((value: T) => string);
  error?: string | ((err: unknown) => string);
};

/**
 * The app's toasts. Components import from here, never from `sonner`, so
 * defaults (durations, wording) live in one place. Rendered by `<Toaster />`
 * in `app/layout.tsx`.
 */
export const notify = {
  success: (message: string, opts?: ExternalToast) => sonner.success(message, opts),
  info: (message: string, opts?: ExternalToast) => sonner.info(message, opts),
  warning: (message: string, opts?: ExternalToast) => sonner.warning(message, opts),
  error: (message: string, opts?: ExternalToast) => sonner.error(message, { duration: ERROR_DURATION, ...opts }),
  /** Error toast for a caught value, with a fallback when it carries no message. */
  fromError: (err: unknown, fallback = "Đã có lỗi xảy ra.", opts?: ExternalToast) =>
    sonner.error(errorMessage(err) || fallback, { duration: ERROR_DURATION, ...opts }),
  /** Loading → success/error toast for `promise`; returns `promise` itself so callers can still await it. */
  promise: <T>(promise: Promise<T>, { loading, success, error }: PromiseMessages<T>): Promise<T> => {
    sonner.promise(promise, {
      loading,
      success,
      error: error ?? ((err: unknown) => errorMessage(err) || "Đã có lỗi xảy ra."),
    });
    return promise;
  },
  dismiss: (id?: string | number) => sonner.dismiss(id),
};
