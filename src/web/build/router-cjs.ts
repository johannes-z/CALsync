import type { BunPlugin } from "bun";
import { dirname, join } from "node:path";

/**
 * Bun's development bundler runs TanStack Router's ES modules in an order that breaks on a
 * circular import between two of them, so the page fails to load with hot reloading on.
 * Their CommonJS build handles the circle. Only used by the development server.
 */
const routerCommonJs: BunPlugin = {
  name: "tanstack-router-core-cjs",
  async setup(build) {
    const manifest = Bun.resolveSync(
      "@tanstack/router-core/package.json",
      import.meta.dir,
    );
    const { exports } = (await Bun.file(manifest).json()) as {
      exports: Record<string, { require?: { default?: string } }>;
    };
    build.onResolve(
      { filter: /^@tanstack\/router-core(\/.*)?$/ },
      ({ path }) => {
        const entry =
          exports[`.${path.slice("@tanstack/router-core".length)}`]?.require
            ?.default;
        return entry ? { path: join(dirname(manifest), entry) } : undefined;
      },
    );
  },
};

export default routerCommonJs;
