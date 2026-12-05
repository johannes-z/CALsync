import { expect, test } from "bun:test";
import { Glob } from "bun";
import { dirname, relative, resolve } from "node:path";

/**
 * Imports flow one way: shared code, then features, then the app. Features do not import each
 * other; the app composes them. See bulletproof-react's project structure.
 */
const ROOT = resolve(import.meta.dir, "../../src/web");

test("imports flow from shared code to features to the app", async () => {
  const offenders: string[] = [];
  for await (const path of new Glob("**/*.{ts,tsx}").scan(ROOT)) {
    const [area, feature] = path.split("/");
    const text = await Bun.file(`${ROOT}/${path}`).text();
    for (const [, spec] of text.matchAll(/from\s+"(\.[^"]+)"/g)) {
      const [toArea, toFeature] = relative(
        ROOT,
        resolve(ROOT, dirname(path), spec!),
      ).split("/");
      const allowed =
        toArea === "app"
          ? area === "app" || path === "main.tsx"
          : toArea === "features"
            ? area === "app" || (area === "features" && feature === toFeature)
            : true;
      if (!allowed) offenders.push(`${path} imports ${spec}`);
    }
  }
  expect(offenders).toEqual([]);
});
