import { RouterProvider } from "@tanstack/react-router";
import { useState } from "react";
import type { Language } from "../../problems.ts";
import type { Api } from "../lib/api.ts";
import { Providers } from "./provider.tsx";
import { makeRouter } from "./router.tsx";

export function App({ api, language }: { api: Api; language: Language }) {
  const [router] = useState(makeRouter);
  return (
    <Providers api={api} language={language}>
      <RouterProvider router={router} />
    </Providers>
  );
}
