import { createRoot } from "react-dom/client";
import { createApi } from "./lib/api.ts";
import { App } from "./app/app.tsx";
import { browserLanguage } from "./lib/i18n.ts";
import { applyTheme, prefersDark } from "./lib/settings.ts";

const language = browserLanguage(navigator.languages);
// Until the account's settings are known.
applyTheme(prefersDark());
document.documentElement.lang = language;
// Kept across hot updates: Bun reports React as changed on the first edit, which would reload the page.
const container = document.getElementById("root");
if (!container) throw new Error("index.html has no #root element");
const root = (import.meta.hot.data.root ??= createRoot(container));
root.render(<App api={createApi()} language={language} />);
