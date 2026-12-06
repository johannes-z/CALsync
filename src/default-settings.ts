// Its own module, so that the interface gets the defaults without the server's schema library.
import type { Settings } from "./server/settings.ts";

export const DEFAULT_SETTINGS: Settings = {
  weekStart: 1,
  theme: "system",
  language: null,
};
