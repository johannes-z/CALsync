import { RouterProvider } from "@tanstack/react-router";
import { useState } from "react";
import type { Language } from "../../problems.ts";
import type { Api } from "../lib/api.ts";
import { createQueryClient } from "../lib/react-query.ts";
import { Providers } from "./provider.tsx";
import { makeRouter } from "./router.tsx";

export function App({ api, language }: { api: Api; language: Language }) {
  const [router] = useState(makeRouter);
  const [queries] = useState(createQueryClient);
  return (
    <Providers api={api} queries={queries} language={language}>
      <RouterProvider router={router} />
    </Providers>
  );
}
