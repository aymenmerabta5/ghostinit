import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { EMBEDDED_TEMPLATE_SOURCES } from "../../src/generation/embedded-template-sources.js";

// scripts/embed-template-sources.ts inlines billing templates so production
// planning never reads the filesystem. The embedded copy shadows the on-disk
// source, so an edit to a billing template that is not re-embedded would
// silently have no effect. This test keeps the generated map honest.
const templateRoot = resolve(import.meta.dir, "../../src/templates");

function collect(directory: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...collect(path));
    else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      result.push(relative(templateRoot, path).replaceAll("\\", "/"));
    }
  }
  return result;
}

function normalize(content: string): string {
  return content.replace(/\r\n?/g, "\n");
}

describe("embedded template sources", () => {
  it("matches every billing template file on disk", () => {
    const paths = collect(join(templateRoot, "billing")).sort();
    expect(Object.keys(EMBEDDED_TEMPLATE_SOURCES).sort()).toEqual(paths);
    for (const path of paths) {
      const disk = normalize(readFileSync(join(templateRoot, ...path.split("/")), "utf8"));
      expect({ path, content: EMBEDDED_TEMPLATE_SOURCES[path] }).toEqual({ path, content: disk });
    }
  });
});
