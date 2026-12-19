import { describe, expect, test } from "bun:test";
import { projectConfigSchema, type ProjectConfig } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";
import type { TemplateFile } from "../../src/templates/shared.js";

function single(framework: "nextjs" | "tanstack-start", api: boolean): TemplateFile[] {
  return generateProjectFiles(
    projectConfigSchema.parse({
      name: "profile-admin-link",
      runtime: "bun",
      mode: "single",
      framework,
      database: "postgres",
      apps: ["web"],
      billing: [],
      features: [],
      auth: true,
      api,
    } satisfies Partial<ProjectConfig>),
    { dryRun: true },
  );
}

function profileView(files: readonly TemplateFile[]): string {
  const content = files.find(
    (entry) => entry.path === "src/features/profile/components/profile-view.tsx",
  )?.content;
  if (!content) throw new Error("Missing generated profile view");
  return content;
}

describe("single-mode profile admin navigation", () => {
  for (const framework of ["nextjs", "tanstack-start"] as const) {
    test(`${framework} links admins only when admin routes are generated`, () => {
      const authOnly = profileView(single(framework, false));
      expect(authOnly).not.toContain("/admin/users");
      expect(authOnly).not.toContain("isAdminRole");

      const withAdmin = profileView(single(framework, true));
      expect(withAdmin).toContain("/admin/users");
      expect(withAdmin).toContain("isAdminRole");
    });
  }
});
