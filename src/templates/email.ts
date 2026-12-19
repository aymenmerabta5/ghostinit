// @allow-long 500: email package + React Email templates + Resend wiring
import {
  codeScripts,
  file,
  packageJson,
  tsconfig,
  normalizeTemplateArgs,
  type TemplateFile,
} from "./shared.js";
import * as v from "./versions.js";
import type { AddonInstallerMap, ProjectMode } from "../lib/addons.js";
import { transactionalEmailLocaleContent } from "./i18n/transactional-email.js";

type Runtime = "node" | "bun";

/* ------------------------------------------------------------------ */
/* Shared fragments — DRY across modes                                 */
/* ------------------------------------------------------------------ */

function constantsContent(mode: ProjectMode): string {
  if (mode === "monorepo") {
    return `import "server-only";
import { env } from "@repo/config/server";

export const EMAIL_FROM = env.EMAIL_FROM ?? "noreply@example.com";
export const EMAIL_FROM_NAME = env.EMAIL_FROM_NAME ?? env.APP_NAME ?? "GhostInit";
export const EMAIL_FROM_FORMATTED = \`\${EMAIL_FROM_NAME} <\${EMAIL_FROM}>\`;
export const RESEND_API_KEY = env.RESEND_API_KEY;
`;
  }
  return `import { env } from "@/lib/env/server";

export const EMAIL_FROM = env.EMAIL_FROM ?? "noreply@example.com";
export const EMAIL_FROM_NAME = env.EMAIL_FROM_NAME ?? env.APP_NAME ?? "GhostInit";
export const EMAIL_FROM_FORMATTED = \`\${EMAIL_FROM_NAME} <\${EMAIL_FROM}>\`;
export const RESEND_API_KEY = env.RESEND_API_KEY;
`;
}

function templatesIndexContent(): string {
  return `export { default as EmailLayout } from "./templates/EmailLayout.js";
export { default as VerifyEmail } from "./templates/VerifyEmail.js";
export { default as ResetPasswordEmail } from "./templates/ResetPassword.js";
export { default as WelcomeEmail } from "./templates/Welcome.js";
export { default as MagicLinkEmail } from "./templates/MagicLink.js";
export {
  EMAIL_LOCALES,
  emailDirection,
  formatTransactionalEmailMessage,
  getTransactionalEmailCopy,
  getTransactionalEmailFallbackLink,
  normalizeEmailLocale,
  resolveEmailLocale,
  transactionalEmailSubject,
} from "./locale.js";
export type { EmailLocale, TransactionalEmailKind } from "./locale.js";
`;
}

function serverIndexContent(): string {
  return `import "server-only";

export { sendEmail } from "./send.js";
export type { SendEmailOptions } from "./send.js";
export { default as EmailLayout } from "./templates/EmailLayout.js";
export { default as VerifyEmail } from "./templates/VerifyEmail.js";
export { default as ResetPasswordEmail } from "./templates/ResetPassword.js";
export { default as WelcomeEmail } from "./templates/Welcome.js";
export { default as MagicLinkEmail } from "./templates/MagicLink.js";
export {
  EMAIL_LOCALES,
  emailDirection,
  formatTransactionalEmailMessage,
  getTransactionalEmailCopy,
  getTransactionalEmailFallbackLink,
  normalizeEmailLocale,
  resolveEmailLocale,
  transactionalEmailSubject,
} from "./locale.js";
export type { EmailLocale, TransactionalEmailKind } from "./locale.js";
export {
  EMAIL_FROM,
  EMAIL_FROM_NAME,
  EMAIL_FROM_FORMATTED,
  RESEND_API_KEY,
} from "./constants.js";
`;
}

function singleIndexContent(): string {
  return `export { sendEmail } from "./send.js";
export type { SendEmailOptions } from "./send.js";
${templatesIndexContent()}export {
  EMAIL_FROM,
  EMAIL_FROM_NAME,
  EMAIL_FROM_FORMATTED,
  RESEND_API_KEY,
} from "./constants.js";
`;
}

// React Email + Resend sending mechanism — copied/adapted from licence-last/src/server/email
// Same for monorepo/single and for Next/TanStack — server-only email is framework-agnostic.
function sendContent(mode: ProjectMode): string {
  const isMonorepo = mode === "monorepo";
  const envImport = isMonorepo
    ? `import { env } from "@repo/config/server";`
    : `import { env } from "@/lib/env/server";`;
  // Single mode stays plain node; monorepo can use server-only guard when available.
  const serverOnlyImport = isMonorepo ? `import "server-only";\n` : ``;
  return `${serverOnlyImport}import * as React from "react";
import { render } from "react-email";
import { Resend } from "resend";
${envImport}

export interface SendEmailOptions {
  from?: string;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
}

export async function sendEmail<T extends object>(
  to: string | string[],
  subject: string,
  EmailComponent: React.ComponentType<T>,
  componentProps: T & React.Attributes,
  options?: SendEmailOptions,
): Promise<{ id: string }> {
  if (!env.RESEND_API_KEY || env.RESEND_API_KEY.includes("REPLACE_WITH")) {
    throw new Error("RESEND_API_KEY is not configured");
  }
  const html = await render(React.createElement(EmailComponent, componentProps));
  const { data, error } = await new Resend(env.RESEND_API_KEY).emails.send({
    from: options?.from ?? env.EMAIL_FROM,
    to: Array.isArray(to) ? to : [to],
    subject,
    html,
    replyTo: options?.replyTo,
    cc: options?.cc,
    bcc: options?.bcc,
  });
  if (error) throw new Error(error.message ?? "Email delivery failed");
  if (!data?.id) throw new Error("Email provider returned no delivery ID");
  return { id: data.id };
}
`;
}

// EmailLayout — Tailwind + pixelBasedPreset, same for Next/TanStack/single (copied from licence-last EmailLayout)
const emailLayoutContent = `import {
  Body,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Tailwind,
  Text,
  pixelBasedPreset,
  type TailwindConfig,
} from "react-email";
import type { ReactNode } from "react";
import { emailDirection, type EmailLocale } from "../locale.js";

const tailwindConfig: TailwindConfig = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: {
        background: "#f6f7f9",
        foreground: "#202127",
        card: "#fdfeff",
        cardForeground: "#202127",
        primary: "#3155d9",
        primaryForeground: "#fdfeff",
        secondary: "#eef0f4",
        secondaryForeground: "#202127",
        muted: "#eef0f4",
        mutedForeground: "#626b79",
        accent: "#edf0fb",
        accentForeground: "#1e2a5a",
        destructive: "#c4314b",
        border: "#e1e4ea",
      },
    },
  },
};

export default function EmailLayout({ children, title = "GhostInit", locale = "en" }: { children: ReactNode; title?: string; locale?: EmailLocale }) {
  return (
    <Html lang={locale} dir={emailDirection(locale)}>
      <Head>
        <title>{title}</title>
      </Head>
      <Preview>{title}</Preview>
      <Tailwind config={tailwindConfig}>
        <Body className="bg-background text-foreground">
          <Container className="mx-auto w-full max-w-[560px] px-5 py-10">
            <Section className="mb-7">
              <Text className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-foreground">GhostInit</Text>
              <Section className="mt-3 h-[2px] w-12 bg-primary" />
              <Section className="mt-1 h-[1px] w-8 bg-border" />
            </Section>
            <Section className="rounded-xl border border-border bg-card px-6 py-8">{children}</Section>
            <Text className="mb-0 mt-6 text-center text-[11px] leading-5 text-mutedForeground">Transactional message from your GhostInit application.</Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

export { tailwindConfig };
`;

const verifyEmailContent = `import { Button, Heading, Section, Text } from "react-email";
import EmailLayout from "./EmailLayout.js";
import {
  formatTransactionalEmailMessage,
  getTransactionalEmailCopy,
  getTransactionalEmailFallbackLink,
  transactionalEmailSubject,
  type EmailLocale,
} from "../locale.js";

export default function VerifyEmail({ link, otp, appName = "GhostInit", locale = "en" }: { link?: string; otp?: string; appName?: string; locale?: EmailLocale }) {
  const copyKind = otp ? "otp" : "verification";
  const copy = getTransactionalEmailCopy(locale, copyKind);
  const values = { appName };
  return (
    <EmailLayout title={transactionalEmailSubject(copyKind, locale, appName)} locale={locale}>
      <Text className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-mutedForeground">{appName}</Text>
      <Heading as="h1" className="mb-0 mt-3 text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] text-foreground">{copy.title}</Heading>
      <Text className="mb-0 mt-3 text-[15px] leading-6 text-mutedForeground">{formatTransactionalEmailMessage(copy.body, values)}</Text>
      {otp ? (
        <Section className="my-6 rounded-lg border border-border bg-muted px-5 py-4">
          <Text dir="ltr" className="m-0 text-center text-[28px] font-semibold tracking-[0.3em] text-foreground">{otp}</Text>
        </Section>
      ) : link ? (
        <>
          <Button className="mt-6 rounded-md bg-primary px-5 py-3 text-[14px] font-medium text-primaryForeground" href={link}>{copy.action}</Button>
          <Text className="mb-0 mt-6 text-[13px] leading-5 text-mutedForeground">{copy.detail}</Text>
          <Text className="mb-0 mt-4 text-[12px] leading-5 text-mutedForeground">{getTransactionalEmailFallbackLink(locale)}</Text>
          <Text className="mb-0 mt-1 break-all text-[12px] leading-5"><a href={link} className="text-primary underline">{link}</a></Text>
        </>
      ) : null}
      {otp ? <Text className="mb-0 mt-4 text-[13px] leading-5 text-mutedForeground">{copy.detail}</Text> : null}
    </EmailLayout>
  );
}
`;

const resetPasswordContent = `import { Button, Heading, Text } from "react-email";
import EmailLayout from "./EmailLayout.js";
import {
  formatTransactionalEmailMessage,
  getTransactionalEmailCopy,
  getTransactionalEmailFallbackLink,
  transactionalEmailSubject,
  type EmailLocale,
} from "../locale.js";

export default function ResetPasswordEmail({ link, appName = "GhostInit", locale = "en" }: { link: string; appName?: string; locale?: EmailLocale }) {
  const copy = getTransactionalEmailCopy(locale, "password-reset");
  return (
    <EmailLayout title={transactionalEmailSubject("password-reset", locale, appName)} locale={locale}>
      <Text className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-mutedForeground">{appName}</Text>
      <Heading as="h1" className="mb-0 mt-3 text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] text-foreground">{copy.title}</Heading>
      <Text className="mb-0 mt-3 text-[15px] leading-6 text-mutedForeground">{formatTransactionalEmailMessage(copy.body, { appName })}</Text>
      <Button className="mt-6 rounded-md bg-primary px-5 py-3 text-[14px] font-medium text-primaryForeground" href={link}>{copy.action}</Button>
      <Text className="mb-0 mt-6 text-[13px] leading-5 text-mutedForeground">{copy.detail}</Text>
      <Text className="mb-0 mt-4 text-[12px] leading-5 text-mutedForeground">{getTransactionalEmailFallbackLink(locale)}</Text>
      <Text className="mb-0 mt-1 break-all text-[12px] leading-5"><a href={link} className="text-primary underline">{link}</a></Text>
    </EmailLayout>
  );
}
`;

const welcomeContent = `import { Button, Heading, Text } from "react-email";
import EmailLayout from "./EmailLayout.js";
import {
  formatTransactionalEmailMessage,
  getTransactionalEmailCopy,
  transactionalEmailSubject,
  type EmailLocale,
} from "../locale.js";

export default function WelcomeEmail({ appName = "GhostInit", name, dashboardUrl = "/dashboard", locale = "en" }: { appName?: string; name?: string; dashboardUrl?: string; locale?: EmailLocale }) {
  const copy = getTransactionalEmailCopy(locale, "welcome");
  const title = name && copy.titleWithName
    ? formatTransactionalEmailMessage(copy.titleWithName, { name })
    : copy.title;
  return (
    <EmailLayout title={transactionalEmailSubject("welcome", locale, appName)} locale={locale}>
      <Text className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-mutedForeground">{appName}</Text>
      <Heading as="h1" className="mb-0 mt-3 text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] text-foreground">{title}</Heading>
      <Text className="mb-0 mt-3 text-[15px] leading-6 text-mutedForeground">{formatTransactionalEmailMessage(copy.body, { appName })}</Text>
      <Button className="mt-6 rounded-md bg-primary px-5 py-3 text-[14px] font-medium text-primaryForeground" href={dashboardUrl}>{copy.action}</Button>
      <Text className="mb-0 mt-6 text-[13px] leading-5 text-mutedForeground">{copy.detail}</Text>
    </EmailLayout>
  );
}
`;

const magicLinkContent = `import { Button, Heading, Text } from "react-email";
import EmailLayout from "./EmailLayout.js";
import {
  formatTransactionalEmailMessage,
  getTransactionalEmailCopy,
  getTransactionalEmailFallbackLink,
  transactionalEmailSubject,
  type EmailLocale,
} from "../locale.js";

export default function MagicLinkEmail({ link, appName = "GhostInit", locale = "en" }: { link: string; appName?: string; locale?: EmailLocale }) {
  const copy = getTransactionalEmailCopy(locale, "magic-link");
  return (
    <EmailLayout title={transactionalEmailSubject("magic-link", locale, appName)} locale={locale}>
      <Text className="m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-mutedForeground">{appName}</Text>
      <Heading as="h1" className="mb-0 mt-3 text-[24px] font-semibold leading-[1.2] tracking-[-0.03em] text-foreground">{copy.title}</Heading>
      <Text className="mb-0 mt-3 text-[15px] leading-6 text-mutedForeground">{formatTransactionalEmailMessage(copy.body, { appName })}</Text>
      <Button className="mt-6 rounded-md bg-primary px-5 py-3 text-[14px] font-medium text-primaryForeground" href={link}>{copy.action}</Button>
      <Text className="mb-0 mt-6 text-[13px] leading-5 text-mutedForeground">{copy.detail}</Text>
      <Text className="mb-0 mt-4 text-[12px] leading-5 text-mutedForeground">{getTransactionalEmailFallbackLink(locale)}</Text>
      <Text className="mb-0 mt-1 break-all text-[12px] leading-5"><a href={link} className="text-primary underline">{link}</a></Text>
    </EmailLayout>
  );
}
`;

function renderTestContent(templateImport: string, hasI18n: boolean): string {
  const locale = hasI18n ? "ar" : "en";
  const expectedTitle = hasI18n ? "تحقق من بريدك الإلكتروني" : "Verify your email";
  const rtlExpectation = hasI18n ? `    expect(html).toContain('dir="rtl"');\n` : "";
  return `import { describe, expect, it } from "bun:test";
import * as React from "react";
import { render, type TailwindConfig } from "react-email";
import VerifyEmail from "${templateImport}";

const configTypeContract = {
  presets: [],
  theme: { extend: { colors: { primary: "#3155d9" } } },
} satisfies TailwindConfig;

describe("React Email integration", () => {
  it("renders a typed template with the supported unified package", async () => {
    expect(configTypeContract.theme.extend.colors.primary).toBe("#3155d9");
    const html = await render(
      React.createElement(VerifyEmail, {
        link: "https://example.test/verify",
        appName: "GhostInit",
        locale: "${locale}",
      }),
    );

    expect(html).toContain("<!DOCTYPE html");
    expect(html).toContain(${JSON.stringify(expectedTitle)});
    expect(html).toContain("https://example.test/verify");
${rtlExpectation}
  });

  it("renders a 6-digit OTP without a verification link", async () => {
    const html = await render(
      React.createElement(VerifyEmail, { otp: "123456", appName: "GhostInit", locale: "${locale}" }),
    );
    expect(html).toContain("123456");
    expect(html).not.toContain("https://example.test/verify");
  });
});
`;
}

export function emailFiles(
  modeOrOpts?: ProjectMode | string | Record<string, unknown>,
  runtimeOrAddons?: Runtime | string | AddonInstallerMap | Record<string, unknown>,
  maybeAddons?: AddonInstallerMap | Record<string, unknown>,
): TemplateFile[] {
  const { mode } = normalizeTemplateArgs(modeOrOpts, runtimeOrAddons, maybeAddons);
  const hasI18n = typeof modeOrOpts === "object" && modeOrOpts !== null && modeOrOpts.i18n === true;
  const testCmd =
    "bun test tests/barrel.test.ts tests/render.test.ts && bun --conditions=react-server test --preload ../../scripts/test-env.ts tests/server-barrel.test.ts";

  const emailDependencies: Record<string, string> = {
    resend: `^${v.email.resend}`,
    react: `^${v.nextStack.react}`,
    "react-dom": `^${v.nextStack["react-dom"]}`,
    "react-email": `^${v.email["react-email"]}`,
    "server-only": `^${v.runtime["server-only"]}`,
  };
  if (mode === "monorepo") {
    (emailDependencies as Record<string, string>)["@repo/config"] = "workspace:*";
  }

  const files: TemplateFile[] = [];

  if (mode === "monorepo") {
    files.push(
      file(
        "packages/email/package.json",
        packageJson({
          name: "@repo/email",
          type: "module",
          scripts: codeScripts({ test: testCmd }),
          exports: {
            ".": "./src/index.ts",
            "./templates": "./src/index.ts",
            "./server": "./src/server.ts",
          },
          dependencies: emailDependencies,
          devDependencies: {
            "bun-types": `^${v.runtime.bun}`,
            "@types/node": `^${v.runtime["@types/node"]}`,
            "@types/react": `^${v.nextStack["@types/react"]}`,
            typescript: `^${v.typescript.typescript}`,
            oxlint: `^${v.tooling.oxlint}`,
            oxfmt: `^${v.tooling.oxfmt}`,
          },
        }),
      ),
      file(
        "packages/email/tsconfig.json",
        tsconfig({
          compilerOptions: {
            jsx: "react-jsx",
            types: ["bun-types", "node"],
            esModuleInterop: true,
            allowSyntheticDefaultImports: true,
          },
          include: ["src/**/*", "tests/**/*"],
        }),
      ),
      file(
        "packages/email/tests/barrel.test.ts",
        `import { describe, it, expect } from "bun:test";
import * as mod from "../src/index.js";

describe("@repo/email barrel", () => {
  it("loads the environment-neutral React Email template API", () => {
    expect(typeof mod.EmailLayout).toBe("function");
    expect(typeof mod.VerifyEmail).toBe("function");
    expect("sendEmail" in mod).toBe(false);
  });
});
`,
      ),
      file(
        "packages/email/tests/server-barrel.test.ts",
        `import { describe, expect, it } from "bun:test";
import * as mod from "../src/server.js";

describe("@repo/email/server barrel", () => {
  it("loads with a test-only validated server environment", () => {
    expect(typeof mod.sendEmail).toBe("function");
    expect(mod.EMAIL_FROM).toBe("noreply@example.test");
  });
});
`,
      ),
      file(
        "packages/email/tests/render.test.ts",
        renderTestContent("../src/templates/VerifyEmail.js", hasI18n),
      ),
      file("packages/email/src/constants.ts", constantsContent("monorepo")),
      file("packages/email/src/locale.ts", transactionalEmailLocaleContent(hasI18n)),
      file("packages/email/src/index.ts", templatesIndexContent()),
      file("packages/email/src/server.ts", serverIndexContent()),
      file("packages/email/src/send.ts", sendContent("monorepo")),
      file("packages/email/src/templates/EmailLayout.tsx", emailLayoutContent),
      file("packages/email/src/templates/VerifyEmail.tsx", verifyEmailContent),
      file("packages/email/src/templates/ResetPassword.tsx", resetPasswordContent),
      file("packages/email/src/templates/Welcome.tsx", welcomeContent),
      file("packages/email/src/templates/MagicLink.tsx", magicLinkContent),
    );
  } else {
    files.push(
      file("src/server/email/constants.ts", constantsContent("single")),
      file("src/server/email/locale.ts", transactionalEmailLocaleContent(hasI18n)),
      file("src/server/email/index.ts", singleIndexContent()),
      file("src/server/email/send.ts", sendContent("single")),
      file("src/server/email/templates/EmailLayout.tsx", emailLayoutContent),
      file("src/server/email/templates/VerifyEmail.tsx", verifyEmailContent),
      file("src/server/email/templates/ResetPassword.tsx", resetPasswordContent),
      file("src/server/email/templates/Welcome.tsx", welcomeContent),
      file("src/server/email/templates/MagicLink.tsx", magicLinkContent),
    );
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}
