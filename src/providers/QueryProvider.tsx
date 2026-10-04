"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

/**
 * Client-side server state: search results and the admin's lists.
 *
 * Reading pages are Server Components and need none of this; the admin is
 * long-lived and mutation-heavy, which is where a query cache earns its place.
 *
 * The client is created inside `useState` so each browser session gets its own
 * instance; a module-level client would be shared across requests on the
 * server and leak one user's data into another's render.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // The admin is the only writer, so re-fetching on every window
            // focus is noise. Mutations invalidate explicitly instead.
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
