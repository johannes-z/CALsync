import { expect, test } from "bun:test";
import { Glob } from "bun";

const ROOT = `${import.meta.dir}/../../src/web`;

// Fluent's standard 4px corners; None and Circular for square and round shapes.
const RADII = ["Medium", "None", "Circular"].map(
  (size) => `tokens.borderRadius${size}`,
);

test("every corner radius is Fluent's 4px, or square or round", async () => {
  const offenders: string[] = [];
  for await (const path of new Glob("**/*.{ts,tsx,css}").scan(ROOT)) {
    const lines = (await Bun.file(`${ROOT}/${path}`).text()).split("\n");
    lines.forEach((line, index) => {
      const radius = line.match(/border-?radius\s*:\s*([^,;}]+)/i)?.[1]?.trim();
      if (radius && !RADII.includes(radius))
        offenders.push(`${path}:${index + 1}: ${line.trim()}`);
    });
  }
  expect(offenders).toEqual([]);
});
