import { expect, test } from "bun:test";
import { Glob } from "bun";

const ROOT = `${import.meta.dir}/../../src/web`;

test("every corner radius comes from a Fluent token", async () => {
  const offenders: string[] = [];
  for await (const path of new Glob("**/*.{ts,tsx,css}").scan(ROOT)) {
    const lines = (await Bun.file(`${ROOT}/${path}`).text()).split("\n");
    lines.forEach((line, index) => {
      const radius = line.match(/border-?radius\s*:\s*([^,;}]+)/i)?.[1]?.trim();
      if (
        radius &&
        !radius.startsWith("tokens.borderRadius") &&
        !radius.includes("var(--borderRadius")
      )
        offenders.push(`${path}:${index + 1}: ${line.trim()}`);
    });
  }
  expect(offenders).toEqual([]);
});
