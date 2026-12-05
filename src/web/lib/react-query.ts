import { QueryClient } from "@tanstack/react-query";

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      // Errors are shown, and most come back on a second try anyway.
      queries: { retry: false, refetchOnWindowFocus: true, staleTime: 10_000 },
    },
  });
