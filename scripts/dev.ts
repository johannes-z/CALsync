/**
 * Development: the interface with hot reloading, and the API in a second process that restarts
 * when server code changes. Bun cannot leave the interface out of a server's watched files, so
 * one process would restart, and reload the page, on every edit of the interface.
 *
 *   bun scripts/dev.ts [server entry]     default src/server/main.ts, or test/demo.ts
 *   bun scripts/dev.ts --interface-only   with the API started separately, as by VS Code
 *
 * The page is served at PUBLIC_URL. The API listens on API_PORT, default 3001.
 */
import { PAGE_PATHS } from "../src/server/app.ts";
import page from "../src/web/index.html";

const publicUrl = new URL(process.env.PUBLIC_URL ?? "http://localhost:3000");
const apiPort = Number(process.env.API_PORT ?? 3001);
const api = `http://localhost:${apiPort}`;

if (!process.argv.includes("--interface-only")) {
  const entry =
    process.argv.slice(2).find((arg) => !arg.startsWith("--")) ??
    "src/server/main.ts";
  const child = Bun.spawn(["bun", "--watch", entry], {
    env: {
      ...process.env,
      PORT: String(apiPort),
      PUBLIC_URL: publicUrl.origin,
      SERVE_INTERFACE: "false",
    },
    stdio: ["inherit", "inherit", "inherit"],
  });
  process.on("exit", () => child.kill());
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => {
      child.kill();
      process.exit(0);
    });
}

Bun.serve({
  port: Number(publicUrl.port || 3000),
  idleTimeout: 255,
  development: { hmr: true },
  routes: Object.fromEntries(PAGE_PATHS.map((path) => [path, page])),
  // Everything else is the API's, and must look to it as if the browser asked it directly.
  async fetch(request) {
    const url = new URL(request.url);
    try {
      return await fetch(
        new Request(api + url.pathname + url.search, request),
        {
          redirect: "manual",
        },
      );
    } catch {
      return new Response("The API is starting. Reload in a moment.", {
        status: 503,
      });
    }
  },
});

console.log(
  JSON.stringify({ event: "interface-ready", url: publicUrl.origin, api }),
);
