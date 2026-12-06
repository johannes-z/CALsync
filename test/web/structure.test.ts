import { expect, test } from "bun:test";
import { Glob } from "bun";
import { dirname, relative, resolve } from "node:path";
import { present } from "../helpers.ts";

// Bulletproof React's rule: shared code, then features, then the app; features never import each other.
const ROOT = resolve(import.meta.dir, "../../src/web");

test("imports flow from shared code to features to the app", async () => {
  const offenders: string[] = [];
  for await (const path of new Glob("**/*.{ts,tsx}").scan(ROOT)) {
    const [area, feature] = path.split("/");
    const text = await Bun.file(`${ROOT}/${path}`).text();
    // shortcut: only static imports are checked, include import() once the interface uses one.
    for (const [, spec] of text.matchAll(/from\s+"(\.[^"]+)"/g)) {
      const [toArea, toFeature] = relative(
        ROOT,
        resolve(ROOT, dirname(path), present(spec)),
      ).split("/");
      const allowed =
        toArea === "app"
          ? area === "app" || area === "testing" || path === "main.tsx"
          : toArea === "features"
            ? area === "app" || (area === "features" && feature === toFeature)
            : true;
      if (!allowed) offenders.push(`${path} imports ${spec}`);
    }
  }
  expect(offenders).toEqual([]);
});
