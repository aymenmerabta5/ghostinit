import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, posix, resolve } from "node:path";
import { analyzeProjectReport } from "../../src/lib/architecture/index.js";
import { checkApplicationLayer } from "../../src/lib/architecture/rules/application-purity.js";
import { checkDomainLayer } from "../../src/lib/architecture/rules/domain-purity.js";
import { checkModuleToModule } from "../../src/lib/architecture/rules/module-isolation.js";
import { FsTransaction } from "../../src/lib/fs.js";

describe("inward domain dependencies", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "ghostinit-domain-boundaries-"));
  });

  afterEach(async () => {
    const target = resolve(root);
    if (
      dirname(target) !== resolve(tmpdir()) ||
      !basename(target).startsWith("ghostinit-domain-boundaries-")
    ) {
      throw new Error("Unsafe domain-boundary fixture cleanup");
    }
    await rm(target, { recursive: true, force: true });
  });

  async function analyze(files: Record<string, string>) {
    const transaction = new FsTransaction(root);
    for (const [path, content] of Object.entries(files)) {
      await transaction.write(path, content);
    }
    await transaction.commit();
    const report = await analyzeProjectReport(root);
    expect(report.complete, JSON.stringify(report.findings)).toBe(true);
    return report.findings;
  }

  for (const mode of ["single", "monorepo"] as const) {
    const moduleRoot =
      mode === "single" ? "src/server/modules/orders" : "packages/modules/src/orders";
    const billingRoot = mode === "single" ? "src/server/billing" : "packages/billing/src";

    test(`${mode} application uses its domain without a packaging exception`, async () => {
      const findings = await analyze({
        [`${moduleRoot}/domain/order.ts`]:
          "export interface Order { id: string; }\nexport const orderId = 'order';\n",
        [`${moduleRoot}/application/read-order.ts`]:
          'import { orderId, type Order } from "../domain/order.js";\nexport function readOrder(): Order { return { id: orderId }; }\n',
      });
      expect(findings).toEqual([]);
    });

    test(`${mode} provider implements a domain-owned contract`, async () => {
      const findings = await analyze({
        [`${billingRoot}/domain/port.ts`]:
          "export interface BillingPort { checkout(): Promise<string>; }\n",
        [`${billingRoot}/providers/example.ts`]:
          'import type { BillingPort } from "../domain/port.js";\nexport const provider: BillingPort = { checkout: async () => "checkout" };\n',
      });
      expect(findings).toEqual([]);
    });

    test(`${mode} domain rejects application dependencies even when they are types`, async () => {
      const path = `${moduleRoot}/domain/order.ts`;
      const findings = await analyze({
        [path]:
          'import type { OrderService } from "../application/service.js";\nexport interface Order { service: OrderService; }\n',
        [`${moduleRoot}/application/service.ts`]:
          "export interface OrderService { save(): Promise<void>; }\n",
      });
      expect(findings).toContainEqual(
        expect.objectContaining({
          id: "layered-dependency-violation",
          file: path,
          severity: "HIGH",
        }),
      );
    });

    test(`${mode} domain rejects provider dependencies even when they are types`, async () => {
      const path = `${billingRoot}/domain/order.ts`;
      const findings = await analyze({
        [path]:
          'import type { ProviderOrder } from "../providers/example.js";\nexport type Order = ProviderOrder;\n',
        [`${billingRoot}/providers/example.ts`]: "export interface ProviderOrder { id: string; }\n",
      });
      expect(findings).toContainEqual(
        expect.objectContaining({
          id: "layered-dependency-violation",
          file: path,
          severity: "HIGH",
        }),
      );
    });

    test(`${mode} modules reject another module's domain`, async () => {
      const path = `${moduleRoot}/application/read-order.ts`;
      const customerPath = `${moduleRoot.replace(/\/orders$/, "/customers")}/domain/customer.ts`;
      const findings = await analyze({
        [path]:
          'import type { Customer } from "../../customers/domain/customer.js";\nexport type OrderCustomer = Customer;\n',
        [customerPath]: "export interface Customer { id: string; }\n",
      });
      for (const id of ["module-to-module-import", "capability-cross-import"]) {
        expect(findings).toContainEqual(
          expect.objectContaining({ id, file: path, severity: "HIGH" }),
        );
      }
    });

    test(`${mode} modules access persistence only through their database infrastructure`, async () => {
      const databasePath =
        mode === "single" ? "src/server/db/index.ts" : "packages/database/src/index.ts";
      const applicationPath = `${moduleRoot}/application/read-order.ts`;
      const adapterPath = `${moduleRoot}/infrastructure/database/orders.ts`;
      const databaseImport = (path: string) =>
        `import { db } from "${posix.relative(posix.dirname(path), databasePath).replace(/\.ts$/, ".js")}";\nexport const database = db;\n`;
      const findings = await analyze({
        [databasePath]: "export const db = {};\n",
        [applicationPath]: databaseImport(applicationPath),
        [adapterPath]: databaseImport(adapterPath),
      });
      expect(findings.filter(({ id }) => id === "database-import-outside-infrastructure")).toEqual([
        expect.objectContaining({ file: applicationPath, severity: "HIGH" }),
      ]);
    });

    test(`${mode} reserved module names are rejected`, async () => {
      const path = `${moduleRoot.replace(/\/orders$/, "/auth")}/domain/user.ts`;
      const findings = await analyze({ [path]: "export interface User { id: string; }\n" });
      expect(findings).toContainEqual(
        expect.objectContaining({ id: "reserved-module-name", file: path, severity: "BLOCKER" }),
      );
    });
  }

  test("the core package receives the same framework isolation as domain folders", async () => {
    const path = "packages/core/src/order.ts";
    const findings = await analyze({
      "packages/core/package.json": JSON.stringify({
        name: "@repo/core",
        dependencies: { react: "19.2.8" },
      }),
      [path]: 'import { useState } from "react";\nexport const useOrder = useState;\n',
    });
    expect(findings).toContainEqual(
      expect.objectContaining({ id: "domain-imports-framework", file: path, severity: "HIGH" }),
    );
  });

  test("the core package cannot depend on a supporting persistence implementation", async () => {
    const path = "packages/core/src/order.ts";
    const findings = await analyze({
      [path]:
        'import { db } from "../../database/src/index.js";\nexport const orderRepository = db;\n',
      "packages/database/src/index.ts": "export const db = {};\n",
    });
    expect(findings).toContainEqual(
      expect.objectContaining({
        id: "database-import-outside-infrastructure",
        file: path,
        severity: "HIGH",
      }),
    );
  });

  test("domain rejects server environment and filesystem/process builtins", async () => {
    const path = "packages/core/src/order.ts";
    const findings = await analyze({
      "packages/config/package.json": JSON.stringify({
        name: "@repo/config",
        exports: { ".": "./src/index.ts", "./server": "./src/server.ts" },
      }),
      "packages/config/src/index.ts": "export const env = {};\n",
      "packages/config/src/server.ts": "export const env = {};\n",
      [path]:
        'import { env } from "@repo/config/server";\nimport { readFileSync } from "node:fs";\nimport { env as publicEnv } from "@repo/config";\nimport { randomUUID } from "node:crypto";\nexport const value = [env, readFileSync, publicEnv, randomUUID];\n',
    });
    const ids = findings.filter(({ file }) => file === path).map(({ id }) => id);
    expect(ids).toContain("domain-imports-server-environment");
    expect(ids).toContain("domain-imports-platform-io");
    expect(ids.filter((id) => id === "domain-imports-server-environment")).toHaveLength(1);
    expect(ids.filter((id) => id === "domain-imports-platform-io")).toHaveLength(1);
  });

  test("database isolation applies to UI and Supporting code but not server adapters", async () => {
    const findings = await analyze({
      "packages/database/package.json": JSON.stringify({
        name: "@repo/database",
        exports: { ".": "./src/index.ts" },
      }),
      "packages/database/src/index.ts": "export const db = {};\n",
      "apps/web/src/components/widget.tsx":
        'import { db } from "@repo/database";\nexport const widget = db;\n',
      "packages/ui/src/button.tsx":
        'import { db } from "@repo/database";\nexport const button = db;\n',
      "apps/web/src/app/api/health/route.ts":
        'import { db } from "@repo/database";\nexport const GET = () => db;\n',
      "packages/auth/src/server.ts":
        'import { db } from "@repo/database";\nexport const auth = db;\n',
    });
    expect(
      findings
        .filter(({ id }) => id === "database-import-outside-infrastructure")
        .map(({ file }) => file)
        .toSorted(),
    ).toEqual(["apps/web/src/components/widget.tsx", "packages/ui/src/button.tsx"]);
  });

  test("modules cannot import the modules root barrel", async () => {
    const path = "packages/modules/src/orders/application/read-order.ts";
    const findings = await analyze({
      "packages/modules/package.json": JSON.stringify({
        name: "@repo/modules",
        exports: { ".": "./src/index.ts" },
      }),
      "packages/modules/src/index.ts": "export { order } from './orders/index.js';\n",
      "packages/modules/src/orders/index.ts": "export const order = 1;\n",
      [path]: 'import { order } from "@repo/modules";\nexport const value = order;\n',
    });
    expect(findings).toContainEqual(
      expect.objectContaining({ id: "module-to-module-import", file: path, severity: "HIGH" }),
    );
  });

  test("relative imports of the modules root barrel are isolated too", async () => {
    const path = "packages/modules/src/orders/application/read-order.ts";
    const findings = await analyze({
      "packages/modules/src/index.ts": "export const order = 1;\n",
      [path]: 'import { order } from "../../index.js";\nexport const value = order;\n',
    });
    expect(findings).toContainEqual(
      expect.objectContaining({ id: "module-to-module-import", file: path, severity: "HIGH" }),
    );
  });

  test("non-module importers may use a module entrypoint but not its internals", () => {
    const findings: Parameters<typeof checkModuleToModule>[0] = [];
    const importer = "packages/services/src/identity/service.ts";
    checkModuleToModule(
      findings,
      importer,
      "D:/generated/packages/services/src/identity/service.ts",
      "@repo/modules/orders",
      undefined,
      "D:/generated/packages/modules/src/orders/index.ts",
    );
    expect(findings).toEqual([]);

    for (const [specifier, target] of [
      [
        "@repo/modules/orders/infrastructure/database",
        "D:/generated/packages/modules/src/orders/infrastructure/database/orders.ts",
      ],
      [
        "@repo/modules/orders/application/read-order",
        "D:/generated/packages/modules/src/orders/application/read-order.ts",
      ],
      [
        "@/server/modules/orders/domain/order",
        "D:/generated/src/server/modules/orders/domain/order.ts",
      ],
    ] as const) {
      const local: Parameters<typeof checkModuleToModule>[0] = [];
      checkModuleToModule(
        local,
        importer,
        "D:/generated/packages/services/src/identity/service.ts",
        specifier,
        undefined,
        target,
      );
      expect(local).toContainEqual(
        expect.objectContaining({ id: "module-private-import", file: importer, severity: "HIGH" }),
      );
    }
  });

  test("application purity follows the layer classifier, not one directory spelling", () => {
    const findings: Parameters<typeof checkApplicationLayer>[0] = [];
    checkApplicationLayer(findings, "packages/services/src/identity/service.ts", "react");
    checkApplicationLayer(
      findings,
      "packages/services/src/identity/applications/service.ts",
      "@orpc/server",
    );
    checkApplicationLayer(findings, "src/server/harness/facade.ts", "next");
    checkApplicationLayer(findings, "packages/services/src/application/server.ts", "next/server");
    expect(findings).toHaveLength(4);
    expect(findings.every(({ id }) => id === "application-imports-framework")).toBe(true);

    const allowed: Parameters<typeof checkApplicationLayer>[0] = [];
    checkApplicationLayer(
      allowed,
      "packages/services/src/application/composition/server.ts",
      "drizzle-orm",
    );
    checkApplicationLayer(allowed, "packages/services/src/identity/service.ts", "@repo/kernel");
    checkApplicationLayer(allowed, "packages/auth/src/server.ts", "next/server");
    checkApplicationLayer(allowed, "packages/services/src/billing/repository.ts", "drizzle-orm");
    expect(allowed).toEqual([]);
  });

  test("relative cross-package imports require a declared workspace dependency", async () => {
    const path = "packages/email/src/send.ts";
    const findings = await analyze({
      "packages/email/package.json": JSON.stringify({ name: "@repo/email" }),
      "packages/kernel/package.json": JSON.stringify({
        name: "@repo/kernel",
        exports: { ".": "./src/index.ts" },
      }),
      "packages/kernel/src/index.ts": "export const ok = true;\n",
      [path]: 'import { ok } from "../../kernel/src/index.js";\nexport const sent = ok;\n',
    });
    expect(findings).toContainEqual(
      expect.objectContaining({
        id: "undeclared-workspace-dependency",
        file: path,
        severity: "HIGH",
      }),
    );
  });

  test("relative cross-package imports stay clean when the dependency is declared", async () => {
    const path = "packages/email/src/send.ts";
    const findings = await analyze({
      "packages/email/package.json": JSON.stringify({
        name: "@repo/email",
        dependencies: { "@repo/kernel": "workspace:*" },
      }),
      "packages/kernel/package.json": JSON.stringify({
        name: "@repo/kernel",
        exports: { ".": "./src/index.ts" },
      }),
      "packages/kernel/src/index.ts": "export const ok = true;\n",
      [path]: 'import { ok } from "../../kernel/src/index.js";\nexport const sent = ok;\n',
    });
    expect(findings.filter(({ rule }) => rule === "dependency-declaration")).toEqual([]);
  });

  test("application purity rejects the same native and client families as domain", () => {
    for (const framework of [
      "expo",
      "expo-router",
      "react-native",
      "react-native-reanimated",
      "electron",
      "convex/react",
    ]) {
      const findings: Parameters<typeof checkApplicationLayer>[0] = [];
      checkApplicationLayer(findings, "packages/services/src/identity/service.ts", framework);
      expect(findings, framework).toContainEqual(
        expect.objectContaining({ id: "application-imports-framework", severity: "HIGH" }),
      );
    }

    const strict: Parameters<typeof checkApplicationLayer>[0] = [];
    checkApplicationLayer(strict, "packages/services/src/application/service.ts", "convex/react");
    expect(strict).toHaveLength(1);

    const allowed: Parameters<typeof checkApplicationLayer>[0] = [];
    checkApplicationLayer(allowed, "packages/services/src/identity/service.ts", "@repo/kernel");
    // Auth/persistence adapters and the pure Convex validator are not clients.
    checkApplicationLayer(allowed, "packages/auth/src/server.ts", "@convex-dev/better-auth/nextjs");
    checkApplicationLayer(allowed, "packages/billing/src/manual.ts", "convex/values");
    // Client-framework types are erased; a server adapter may name them.
    checkApplicationLayer(allowed, "packages/auth/src/server.ts", "convex/react", true);
    expect(allowed).toEqual([]);
  });

  test("domain rejects native and client framework families", () => {
    for (const framework of [
      "expo",
      "expo-router",
      "react-native",
      "react-native-reanimated",
      "electron",
      "convex/react",
      "@convex-dev/better-auth",
    ]) {
      const findings: Parameters<typeof checkDomainLayer>[0] = [];
      checkDomainLayer(findings, "packages/core/src/order.ts", framework);
      expect(findings, framework).toContainEqual(
        expect.objectContaining({ id: "domain-imports-framework", severity: "HIGH" }),
      );
    }
    const allowed: Parameters<typeof checkDomainLayer>[0] = [];
    checkDomainLayer(allowed, "packages/core/src/order.ts", "zod");
    expect(allowed).toEqual([]);
  });
});
