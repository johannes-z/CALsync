import { createRoot } from "react-dom/client";
import { createApi } from "./lib/api.ts";
import { App } from "./app/app.tsx";
import { browserLanguage } from "./lib/i18n.ts";
import { applyTheme, prefersDark } from "./lib/settings.ts";

const language = browserLanguage(navigator.languages);
// Until the account's settings are known.
applyTheme(prefersDark());
document.documentElement.lang = language;
// Kept across hot updates, so that the page keeps its state. Bun reports React itself as changed
// on the first edit after starting, which without this would reload the page.
const root = (import.meta.hot.data.root ??= createRoot(
  document.getElementById("root")!,
));
root.render(<App api={createApi()} language={language} />);
