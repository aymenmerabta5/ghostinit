import { describe, expect, test } from "bun:test";
import {
  ALLOWED_LAYER_EDGES,
  getLayerFromFilePath,
  getLayerFromImport,
  isLayerEdgeAllowed,
  type ArchitectureLayer,
} from "../../src/lib/architecture/rules/layer-policy.js";
import {
  checkLayerCoverage,
  checkLayeredDependency,
} from "../../src/lib/architecture/rules/layered.js";
import { checkPrivatePath } from "../../src/lib/architecture/rules/private-path.js";
import {
  checkVendorIsolation,
  isFeatureRemoteAdapterImport,
} from "../../src/lib/architecture/rules/vendor.js";
import { checkModuleToModule } from "../../src/lib/architecture/rules/module-isolation.js";
import { checkCapabilityIsolation } from "../../src/lib/architecture/rules/capability.js";
import { checkDatabaseIsolation } from "../../src/lib/architecture/rules/database.js";
import { isRemoteImport } from "../../src/lib/architecture/frontend/classify.js";

const layers: ArchitectureLayer[] = [
  "UI",
  "Transport",
  "Domain",
  "Application",
  "Vendors",
  "Supporting",
];

describe("architecture layer policy", () => {
  test("publishes an explicit, complete six by six edge matrix", () => {
    expect(Object.keys(ALLOWED_LAYER_EDGES).toSorted()).toEqual([...layers].toSorted());
    const expected: Record<ArchitectureLayer, ArchitectureLayer[]> = {
      UI: layers,
      Transport: ["Transport", "Domain", "Application", "Vendors", "Supporting"],
      Domain: ["Domain", "Supporting"],
      Application: ["Domain", "Application", "Vendors", "Supporting"],
      Vendors: ["Domain", "Vendors", "Supporting"],
      Supporting: ["Supporting"],
    };
    for (const source of layers) {
      for (const target of layers) {
        expect(isLayerEdgeAllowed(source, target), `${source} -> ${target}`).toBe(
          expected[source].includes(target),
        );
      }
    }
  });

  test("classifies all generated runtime families", () => {
    const cases: Array<[string, ArchitectureLayer]> = [
      ["apps/web/src/app/page.tsx", "UI"],
      ["apps/mobile/app/index.tsx", "UI"],
      ["apps/desktop/src/renderer/routes/index.tsx", "UI"],
      ["apps/desktop/src/renderer/adapters/messaging/convex.ts", "Transport"],
      ["src/renderer/adapters/messaging/convex.ts", "Transport"],
      ["apps/mobile/src/adapters/messaging/postgres.ts", "Transport"],
      ["src/adapters/messaging/postgres.ts", "Transport"],
      ["apps/mobile/src/lib/auth-client.ts", "Transport"],
      ["apps/mobile/src/lib/orpc.ts", "Transport"],
      ["apps/mobile/src/lib/realtime.ts", "Transport"],
      ["apps/desktop/src/renderer/lib/orpc.ts", "Transport"],
      ["apps/desktop/src/renderer/lib/realtime.ts", "Transport"],
      ["apps/web/src/lib/api-contract.ts", "Transport"],
      ["src/renderer/lib/api-contract.ts", "Transport"],
      ["apps/desktop/src/main.ts", "Transport"],
      ["apps/web/src/app/api/health/route.ts", "Transport"],
      ["apps/web/src/server/http/rpc.server.ts", "Transport"],
      ["apps/web/src/server/http/webhooks/stripe.server.ts", "Transport"],
      ["src/server/http/webhooks/paddle.server.ts", "Transport"],
      ["src/server/http/webhooks/stripe.server.ts", "Transport"],
      ["apps/web/src/server/transport/websocket-auth.ts", "Transport"],
      ["apps/web/server/transport/websocket-auth.ts", "Transport"],
      ["src/server/transport/websocket-auth.ts", "Transport"],
      ["server/transport/websocket-auth.ts", "Transport"],
      ["apps/web/src/server/config/env.ts", "Supporting"],
      ["packages/api/src/index.ts", "Transport"],
      ["packages/api/src/procedures/users.ts", "Transport"],
      ["packages/services/src/application/composition/adapters/identity/convex.ts", "Application"],
      ["packages/core/src/identity/domain/user.ts", "Domain"],
      ["packages/services/src/identity/application/service.ts", "Application"],
      ["packages/jobs-runtime/src/adapters/jobs/postgres.ts", "Application"],
      ["packages/jobs-runtime/src/workers/jobs/worker.ts", "Application"],
      ["packages/analytics/src/server/posthog-server.ts", "Supporting"],
      ["packages/pdf/src/index.ts", "Supporting"],
      ["packages/cache/src/index.ts", "Supporting"],
      ["apps/harness/agent/tools/check.ts", "Application"],
      ["src/server/email/send.ts", "Application"],
      ["src/server/harness/facade.ts", "Application"],
      ["src/server/storage/index.ts", "Supporting"],
      ["src/server/realtime/index.ts", "Supporting"],
      ["src/server/analytics/index.ts", "Supporting"],
      ["scripts/check-server-only.cjs", "Supporting"],
      ["apps/web/next.config.ts", "Supporting"],
      ["tests/smoke.test.ts", "UI"],
      ["packages/billing/src/providers/stripe/client.ts", "Vendors"],
      ["convex/users.ts", "Vendors"],
      ["packages/database/src/index.ts", "Supporting"],
      ["tooling/architecture/src/index.ts", "Supporting"],
      ["src/app/page.tsx", "UI"],
      ["src/routes/api/health.ts", "Transport"],
      ["next-server.ts", "Transport"],
      ["apps/web/server.ts", "Transport"],
      ["packages/modules/src/orders/domain.ts", "Domain"],
      ["packages/modules/src/orders/application/read-order.ts", "Application"],
      ["packages/ui/src/domain/button.tsx", "Supporting"],
      ["src/lib/orpc.ts", "Transport"],
      ["src/lib/env/server.ts", "Supporting"],
      ["src/lib/translations.ts", "UI"],
      ["src/i18n/messages/en.json", "Supporting"],
      ["apps/mobile/src/i18n/messages/ar.json", "Supporting"],
      ["src/i18n/runtime.ts", "UI"],
      ["src/types/index.ts", "Supporting"],
      ["apps/web/src/types/api.ts", "Supporting"],
      ["src/global.d.ts", "Supporting"],
    ];
    for (const [file, expected] of cases) {
      expect(getLayerFromFilePath(file)?.name, file).toBe(expected);
    }
  });

  test("classifies third-party auth clients as vendors behind typed client transports", () => {
    expect(getLayerFromImport("better-auth/react")?.name).toBe("Vendors");
    expect(getLayerFromImport("better-auth/client/plugins")?.name).toBe("Vendors");
    expect(getLayerFromImport("next/server")?.name).toBe("Supporting");
    expect(getLayerFromImport("@orpc/server")?.name).toBe("Transport");
  });

  test("fails closed for owned source without a layer and classifies former exemptions", () => {
    const findings: Parameters<typeof checkLayerCoverage>[0] = [];
    checkLayerCoverage(findings, "packages/unknown/src/index.ts");
    expect(findings).toContainEqual(
      expect.objectContaining({
        id: "unclassified-source-layer",
        file: "packages/unknown/src/index.ts",
        severity: "HIGH",
      }),
    );
    const classified: Parameters<typeof checkLayerCoverage>[0] = [];
    for (const file of [
      "packages/database/src/index.ts",
      "src/lib/env/server.ts",
      "src/lib/orpc.ts",
      "next-server.ts",
      "apps/web/src/app/page.tsx",
    ])
      checkLayerCoverage(classified, file);
    expect(classified).toEqual([]);
  });

  test("Supporting sub-buckets keep Domain away from shared presentation", () => {
    const violations: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(violations, "packages/core/src/order.ts", "x", "@repo/ui");
    checkLayeredDependency(
      violations,
      "packages/core/src/order.ts",
      "x",
      "@repo/ui/contract",
      "packages/ui/src/contract.ts",
    );
    checkLayeredDependency(violations, "packages/database/src/index.ts", "x", "@repo/ui");
    expect(violations).toHaveLength(3);
    expect(
      violations.every(
        ({ id, severity }) => id === "layered-dependency-violation" && severity === "HIGH",
      ),
    ).toBe(true);

    const allowed: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(allowed, "packages/core/src/order.ts", "x", "@repo/kernel");
    checkLayeredDependency(allowed, "packages/ui/src/index.ts", "x", "@repo/kernel");
    checkLayeredDependency(allowed, "packages/ui/src/index.ts", "x", "@repo/config");
    expect(allowed).toEqual([]);
  });

  test("translation catalogs are supporting data, not i18n presentation", () => {
    const allowed: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(
      allowed,
      "src/lib/i18n-model.ts",
      "x",
      "../i18n/messages/en.json",
      "src/i18n/messages/en.json",
    );
    expect(allowed).toEqual([]);

    const violations: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(
      violations,
      "src/lib/i18n-model.ts",
      "x",
      "../i18n/runtime",
      "src/i18n/runtime.ts",
    );
    expect(violations).toContainEqual(
      expect.objectContaining({
        id: "layered-dependency-violation",
        severity: "HIGH",
        file: "src/lib/i18n-model.ts",
      }),
    );
  });

  test("private paths block the gate while public paths stay clean", () => {
    const findings: Parameters<typeof checkPrivatePath>[0] = [];
    checkPrivatePath(findings, "src/feature.ts", "../private/secret", "src/private/secret.ts");
    checkPrivatePath(findings, "src/feature.ts", "../../_/internal", "src/_/internal.ts");
    expect(findings).toHaveLength(2);
    expect(findings).toContainEqual(
      expect.objectContaining({ id: "private-path-import", severity: "HIGH" }),
    );

    const allowed: Parameters<typeof checkPrivatePath>[0] = [];
    checkPrivatePath(allowed, "src/feature.ts", "../public/secret", "src/public/secret.ts");
    checkPrivatePath(allowed, "src/feature.ts", "./_shared/format", "src/_shared/format.ts");
    expect(allowed).toEqual([]);
  });

  test("modules inside a private boundary may import their own siblings", () => {
    const allowed: Parameters<typeof checkPrivatePath>[0] = [];
    checkPrivatePath(allowed, "src/private/impl.ts", "./sibling", "src/private/sibling.ts");
    checkPrivatePath(allowed, "src/_/internal.ts", "../_/helper", "src/_/helper.ts");
    checkPrivatePath(allowed, "src/private/impl.ts", "./plain", "src/private/plain.ts");
    expect(allowed).toEqual([]);

    const crossBoundary: Parameters<typeof checkPrivatePath>[0] = [];
    checkPrivatePath(crossBoundary, "src/private/impl.ts", "../_/internal", "src/_/internal.ts");
    checkPrivatePath(crossBoundary, "src/feature.ts", "./_/format", "src/_/format.ts");
    expect(crossBoundary).toHaveLength(2);
    expect(
      crossBoundary.every(
        ({ id, severity }) => id === "private-path-import" && severity === "HIGH",
      ),
    ).toBe(true);
  });

  test("allows provider SDKs only in the explicit server webhook transport tree", () => {
    const serverFindings: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(
      serverFindings,
      "apps/web/src/server/http/webhooks/stripe.server.ts",
      "stripe",
    );
    checkVendorIsolation(
      serverFindings,
      "src/server/http/webhooks/paddle.server.ts",
      "@paddle/paddle-node-sdk",
    );
    expect(serverFindings).toEqual([]);

    const uiFindings: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(uiFindings, "apps/web/src/app/billing/page.tsx", "stripe");
    expect(uiFindings).toContainEqual(expect.objectContaining({ id: "ui-imports-vendor" }));
  });

  test("vendor isolation follows resolved provider targets across layers", () => {
    const applicationFindings: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(applicationFindings, "packages/services/src/billing/service.ts", "stripe");
    checkVendorIsolation(
      applicationFindings,
      "apps/web/src/features/billing/screen.tsx",
      "../../server/billing/providers/stripe",
      "apps/web/src/server/billing/providers/stripe.ts",
    );
    expect(applicationFindings.filter(({ id }) => id === "ui-imports-vendor")).toHaveLength(2);

    const allowed: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(allowed, "packages/billing/src/providers/stripe/client.ts", "stripe");
    checkVendorIsolation(
      allowed,
      "packages/billing/src/index.ts",
      "./providers/stripe",
      "packages/billing/src/providers/stripe.ts",
    );
    checkVendorIsolation(allowed, "apps/web/src/app/api/webhooks/stripe/route.ts", "stripe");
    checkVendorIsolation(allowed, "src/adapters/billing/paddle.ts", "@paddle/paddle-js");
    expect(allowed).toEqual([]);
  });

  test("provider implementations may only import their own provider SDK", () => {
    const ownProvider: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(ownProvider, "packages/billing/src/providers/stripe/client.ts", "stripe");
    checkVendorIsolation(
      ownProvider,
      "packages/billing/src/providers/paddle/client.ts",
      "@paddle/paddle-node-sdk",
    );
    checkVendorIsolation(
      ownProvider,
      "apps/web/src/server/billing/providers/chargily/client.ts",
      "@chargily/chargily-pay",
    );
    expect(ownProvider).toEqual([]);

    const crossProvider: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(
      crossProvider,
      "packages/billing/src/providers/stripe/client.ts",
      "@paddle/paddle-node-sdk",
    );
    expect(crossProvider).toContainEqual(
      expect.objectContaining({ id: "ui-imports-vendor", severity: "HIGH" }),
    );
  });

  test("path classification is case-insensitive like Windows resolution", () => {
    expect(getLayerFromFilePath("Packages\\Modules\\src\\Orders\\Domain\\Order.ts")?.name).toBe(
      "Domain",
    );
    expect(getLayerFromFilePath("Apps\\Web\\src\\app\\api\\health\\route.ts")?.name).toBe(
      "Transport",
    );
    expect(getLayerFromFilePath("SRC\\SERVER\\HTTP\\RPC.SERVER.TS")?.name).toBe("Transport");

    const privateFindings: Parameters<typeof checkPrivatePath>[0] = [];
    checkPrivatePath(
      privateFindings,
      "src/feature.ts",
      "../PRIVATE/secret",
      "src/PRIVATE/secret.ts",
    );
    expect(privateFindings).toContainEqual(
      expect.objectContaining({ id: "private-path-import", severity: "HIGH" }),
    );

    const databaseFindings: Parameters<typeof checkDatabaseIsolation>[0] = [];
    checkDatabaseIsolation(
      databaseFindings,
      "packages/kernel/src/index.ts",
      "./internal",
      "packages/DATABASE/src/index.ts",
    );
    expect(databaseFindings).toContainEqual(
      expect.objectContaining({ id: "database-import-outside-infrastructure" }),
    );

    const vendorFindings: Parameters<typeof checkVendorIsolation>[0] = [];
    checkVendorIsolation(
      vendorFindings,
      "apps/web/src/app/page.tsx",
      "./impl",
      "apps/web/src/SERVER/Billing/Providers/Stripe.ts",
    );
    expect(vendorFindings).toContainEqual(expect.objectContaining({ id: "ui-imports-vendor" }));

    const moduleFindings: Parameters<typeof checkModuleToModule>[0] = [];
    checkModuleToModule(
      moduleFindings,
      "packages/services/src/identity/service.ts",
      "D:/generated/packages/services/src/identity/service.ts",
      "@repo/modules/Orders/Infrastructure/Database",
      undefined,
      "D:/generated/packages/modules/src/Orders/Infrastructure/Database.ts",
    );
    expect(moduleFindings).toContainEqual(
      expect.objectContaining({ id: "module-private-import", severity: "HIGH" }),
    );

    const capabilityFindings: Parameters<typeof checkCapabilityIsolation>[0] = [];
    checkCapabilityIsolation(
      capabilityFindings,
      "packages/Services/src/billing/index.ts",
      "D:/generated/packages/Services/src/billing/index.ts",
      "../email/index",
      "packages/services/src/email/index.ts",
    );
    expect(capabilityFindings).toContainEqual(
      expect.objectContaining({ id: "capability-cross-import", severity: "HIGH" }),
    );
  });

  test("shared presentation is reachable only from UI and from itself", () => {
    const violations: Parameters<typeof checkLayeredDependency>[0] = [];
    for (const source of [
      "packages/services/src/identity/service.ts",
      "packages/api/src/index.ts",
      "packages/billing/src/providers/stripe/client.ts",
      "packages/database/src/index.ts",
    ]) {
      checkLayeredDependency(violations, source, "x", "@repo/ui");
    }
    expect(violations).toHaveLength(4);
    expect(
      violations.every(
        ({ id, severity }) => id === "layered-dependency-violation" && severity === "HIGH",
      ),
    ).toBe(true);

    const allowed: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(allowed, "apps/web/src/app/page.tsx", "x", "@repo/ui");
    checkLayeredDependency(allowed, "packages/ui/src/index.ts", "x", "@repo/ui");
    expect(allowed).toEqual([]);
  });

  test("browser-safe auth clients and the Convex validator are not server layers", () => {
    const findings: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(
      findings,
      "apps/web/src/features/billing/screen.tsx",
      "x",
      "@repo/auth/client",
    );
    checkLayeredDependency(
      findings,
      "apps/web/src/features/billing/screen.tsx",
      "x",
      "better-auth/react",
    );
    expect(findings).toEqual([]);

    const serverRoot: Parameters<typeof checkLayeredDependency>[0] = [];
    checkLayeredDependency(
      serverRoot,
      "apps/web/src/features/billing/screen.tsx",
      "x",
      "@repo/auth",
    );
    expect(serverRoot).toContainEqual(
      expect.objectContaining({ id: "feature-imports-server-layer", severity: "HIGH" }),
    );

    expect(isFeatureRemoteAdapterImport("convex/values")).toBe(false);
    expect(isFeatureRemoteAdapterImport("convex/react")).toBe(true);
    expect(isRemoteImport("convex/values")).toBe(false);
    expect(isRemoteImport("convex/react")).toBe(true);
  });
});
