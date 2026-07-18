"use client";

/**
 * What this file does:
 * Provides the React Query client used by the dashboard's data hooks.
 * What calls it:
 * src/app/layout.tsx.
 * What it calls:
 * QueryClientProvider from @tanstack/react-query.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Recreating the QueryClient on every render, which blows away caching and inflight request state.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useState } from "react";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
