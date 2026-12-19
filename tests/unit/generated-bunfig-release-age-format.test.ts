import { describe, expect, test } from "bun:test";
import { bunfig } from "../../src/templates/root/package.js";
import { readme } from "../../src/templates/root/config.js";

describe("generated bunfig release-age formatting", () => {
  test("an empty exclusion list stays canonical", () => {
    expect(bunfig().content).toContain("minimumReleaseAgeExcludes = []");
  });

  test("exclusion entries are sorted, deduplicated, and spaced for oxfmt", () => {
    const content = bunfig([
      { package: "tar" },
      { package: "cross-spawn" },
      { package: "tar" },
    ]).content;
    expect(content).toContain('minimumReleaseAgeExcludes = ["cross-spawn", "tar"]');
    expect(content).not.toContain('["cross-spawn","tar"]');
    expect(Bun.TOML.parse(content)).toMatchObject({
      install: { minimumReleaseAgeExcludes: ["cross-spawn", "tar"] },
    });
  });

  test("the README does not claim the exclusion list is always empty", () => {
    const content = readme("example", "bun").content;
    expect(content).not.toContain("has no minimum-release-age exclusions");
    expect(content).toContain("bunfig.toml");
    expect(content).toContain("reviewed");
  });
});
