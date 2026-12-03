import { describe, expect, test } from "bun:test";
import { projectConfigSchema } from "../../src/lib/config.js";
import { generateProjectFiles } from "../../src/templates/default.js";

const EMAIL_MATRIX = (["monorepo", "single"] as const).flatMap((mode) =>
  (["nextjs", "tanstack-start"] as const).flatMap((framework) =>
    ([false, true] as const).map((email) => ({
      key: `${mode}/${framework}/email-${email ? "on" : "off"}`,
      mode,
      framework,
      email,
      files: generateProjectFiles(
        projectConfigSchema.parse({
          name: "demo",
          mode,
          framework,
          preset: "custom",
          auth: true,
          api: true,
          email,
          analytics: false,
          database: "postgres",
          billing: [],
          apps: ["web"],
        }),
      ),
    })),
  ),
);

const EMAIL_DEPENDENCIES = ["resend", "react-email"] as const;
const DEPRECATED_REACT_EMAIL_DEPENDENCIES = [
  "@react-email/components",
  "@react-email/render",
  "@react-email/tailwind",
] as const;
const EMAIL_DEPENDENCY_SURFACE = [
  ...EMAIL_DEPENDENCIES,
  ...DEPRECATED_REACT_EMAIL_DEPENDENCIES,
] as const;

describe("generated email capability", () => {
  for (const corner of EMAIL_MATRIX) {
    test(`${corner.key} follows the complete email boundary`, () => {
      const byPath = new Map(corner.files.map((file) => [file.path, file.content]));
      const read = (path: string): string => byPath.get(path) ?? "";
      const emailSendPath =
        corner.mode === "monorepo" ? "packages/email/src/send.ts" : "src/server/email/send.ts";
      const emailManifestPath =
        corner.mode === "monorepo" ? "packages/email/package.json" : "package.json";
      const emailLayoutPath =
        corner.mode === "monorepo"
          ? "packages/email/src/templates/EmailLayout.tsx"
          : "src/server/email/templates/EmailLayout.tsx";
      const emailRenderTestPath = "packages/email/tests/render.test.ts";
      const authPath =
        corner.mode === "monorepo" ? "packages/auth/src/server.ts" : "src/server/auth/index.ts";
      const forgotPath =
        corner.mode === "monorepo"
          ? corner.framework === "nextjs"
            ? "apps/web/src/app/auth/forgot-password/page.tsx"
            : "apps/web/src/routes/auth/forgot-password.tsx"
          : corner.framework === "nextjs"
            ? "src/app/auth/forgot-password/page.tsx"
            : "src/routes/auth/forgot-password.tsx";
      const resetPath = forgotPath.replace("forgot-password", "reset-password");
      const authFormRoot = corner.mode === "monorepo" ? "apps/web/src" : "src";
      const signInPath =
        corner.mode === "monorepo"
          ? corner.framework === "nextjs"
            ? "apps/web/src/app/auth/sign-in/page.tsx"
            : "apps/web/src/routes/auth/sign-in.tsx"
          : corner.framework === "nextjs"
            ? "src/app/auth/sign-in/page.tsx"
            : "src/routes/auth/sign-in.tsx";
      const signInFeature = [
        read(signInPath),
        read(
          corner.mode === "monorepo"
            ? "apps/web/src/features/auth/components/sign-in-form.tsx"
            : "src/features/auth/components/sign-in-form.tsx",
        ),
      ].join("\n");
      const auth = read(authPath);
      const envExample = read(".env.example");
      const envLocal = read(".env.local");
      const typedEnv = read(
        corner.mode === "monorepo"
          ? "packages/config/src/server-schema.ts"
          : "src/lib/env/server-schema.ts",
      );
      const agents = read("AGENTS.md");
      const allAgentDocs = [
        read("AGENTS.md"),
        read("CLAUDE.md"),
        read(".cursor/rules/ghostinit.mdc"),
        read(".windsurf/rules/ghostinit.md"),
      ].join("\n");

      if (corner.email) {
        const manifest = JSON.parse(read(emailManifestPath)) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        for (const dependency of EMAIL_DEPENDENCIES) {
          expect(manifest.dependencies?.[dependency], `${corner.key}: ${dependency}`).toBeDefined();
        }
        for (const dependency of DEPRECATED_REACT_EMAIL_DEPENDENCIES) {
          expect(
            manifest.dependencies?.[dependency],
            `${corner.key}: ${dependency}`,
          ).toBeUndefined();
        }
        if (corner.mode === "monorepo") {
          const emailTsconfig = JSON.parse(read("packages/email/tsconfig.json")) as {
            compilerOptions?: { types?: string[] };
            include?: string[];
          };
          expect(manifest.devDependencies?.["bun-types"]).toBeDefined();
          expect(emailTsconfig.compilerOptions?.types).toContain("bun-types");
          expect(emailTsconfig.include).toContain("tests/**/*");
          const renderTest = read(emailRenderTestPath);
          expect(renderTest).toContain("satisfies TailwindConfig");
          expect(renderTest).toContain("const html = await render(");
          expect(renderTest).toContain('expect(html).toContain("<!DOCTYPE html")');
        }
        expect(read(emailSendPath), `${corner.key}: send implementation`).not.toBe("");
        expect(auth).toContain("sendResetPassword");
        expect(auth).toContain("sendVerificationEmail");
        expect(read(forgotPath)).not.toBe("");
        expect(read(resetPath)).not.toBe("");
        expect(read(`${authFormRoot}/features/auth/components/reset-password-form.tsx`)).not.toBe(
          "",
        );
        expect(read(`${authFormRoot}/features/auth/components/two-factor-form.tsx`)).not.toBe("");
        expect(signInFeature).toContain("/auth/forgot-password");
        expect(envExample).toContain("RESEND_API_KEY=");
        expect(envLocal).toContain("RESEND_API_KEY=");
        expect(typedEnv).toContain("RESEND_API_KEY");
        expect(typedEnv).toContain("EMAIL_FROM");
        expect(agents).toContain(corner.mode === "monorepo" ? "@repo/email" : "src/server/email");

        const send = read(emailSendPath);
        const layout = read(emailLayoutPath);
        const emailSource = corner.files
          .filter(({ path }) =>
            corner.mode === "monorepo"
              ? path.startsWith("packages/email/")
              : path.startsWith("src/server/email/"),
          )
          .map(({ content }) => content)
          .join("\n");
        expect(send).toContain('import { render } from "react-email"');
        expect(layout).toContain('from "react-email"');
        expect(layout).toContain("type TailwindConfig");
        for (const dependency of DEPRECATED_REACT_EMAIL_DEPENDENCIES) {
          expect(emailSource, `${corner.key}: source import ${dependency}`).not.toContain(
            dependency,
          );
        }
        expect(send).toContain('throw new Error("RESEND_API_KEY is not configured")');
        expect(send).toContain('throw new Error(error.message ?? "Email delivery failed")');
        expect(send).toContain('throw new Error("Email provider returned no delivery ID")');
        expect(send).not.toContain("return { success: false");
        expect(send).not.toContain("sendEmailHtml");
        expect(send).toContain("replyTo: options?.replyTo");
        expect(send).toContain("cc: options?.cc");
        expect(send).toContain("bcc: options?.bcc");
        expect(
          corner.files.some(({ path }) =>
            /templates\/(?:forgot-password|verification)\.ts$/.test(path),
          ),
        ).toBe(false);
      } else {
        for (const dependency of EMAIL_DEPENDENCY_SURFACE) {
          for (const path of [
            "package.json",
            "apps/web/package.json",
            "packages/auth/package.json",
          ]) {
            const source = read(path);
            if (!source) continue;
            const manifest = JSON.parse(source) as { dependencies?: Record<string, string> };
            expect(
              manifest.dependencies?.[dependency],
              `${corner.key}: ${path} -> ${dependency}`,
            ).toBeUndefined();
          }
        }
        expect(read(emailSendPath)).toBe("");
        expect(read(emailRenderTestPath)).toBe("");
        expect(auth).not.toContain("@repo/email");
        expect(auth).not.toContain("@/server/email");
        expect(auth).not.toContain("sendResetPassword");
        expect(auth).not.toContain("sendVerificationEmail");
        expect(auth).not.toContain("magicLink(");
        expect(read(forgotPath)).toBe("");
        expect(read(resetPath)).toBe("");
        expect(read(`${authFormRoot}/features/auth/components/reset-password-form.tsx`)).toBe("");
        expect(read(`${authFormRoot}/features/auth/components/two-factor-form.tsx`)).toBe("");
        expect(signInFeature).not.toContain("/auth/forgot-password");
        expect(envExample).not.toContain("RESEND_API_KEY");
        expect(envLocal).not.toContain("RESEND_API_KEY");
        expect(typedEnv).not.toContain("RESEND_API_KEY");
        expect(typedEnv).not.toContain("EMAIL_FROM");
        expect(typedEnv).not.toContain("EMAIL_FROM_NAME");
        expect(agents).not.toContain("packages/email");
        expect(agents).not.toContain("src/server/email");
        expect(agents).not.toContain("forgot-password");
        expect(agents).not.toContain("reset-password");
        expect(agents).not.toContain("send-reset-password");
        expect(agents).not.toContain("Resend");
        if (corner.mode === "monorepo") {
          for (const claim of [
            "packages/services + billing + email",
            "modules+billing+email+database",
            "packages/email",
            "@repo/email",
            "emailFiles",
            "recovery routes",
            "auth callbacks",
            "Email disabled",
          ]) {
            expect(allAgentDocs, `${corner.key}: ${claim}`).not.toContain(claim);
          }
        }
      }
    });
  }
});
