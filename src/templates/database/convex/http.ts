export function convexHttpContent(hasAuth = true, hasManualBilling = false): string {
  return [
    'import { httpRouter } from "convex/server";',
    'import { httpAction } from "./_generated/server";',
    ...(hasAuth ? ['import { authComponent, createAuth } from "./auth";'] : []),
    ...(hasManualBilling
      ? ['import { uploadReceipt, downloadReceipt } from "./manualPaymentsHttp";']
      : []),
    "",
    "const http = httpRouter();",
    "",
    // The component's CORS router derives the origin allowlist from the auth
    // trustedOrigins and answers preflight for GET/POST. Passing our own headers
    // keeps cookie and Expo clients working without a hand-written OPTIONS route.
    ...(hasAuth
      ? [
          "authComponent.registerRoutes(http, createAuth, {",
          "  cors: {",
          '    allowedHeaders: ["Cookie", "Expo-Origin"],',
          "  },",
          "});",
        ]
      : []),
    ...(hasManualBilling
      ? [
          'http.route({ path: "/api/manual-payments", method: "POST", handler: uploadReceipt });',
          'http.route({ path: "/api/manual-payments/receipt", method: "GET", handler: downloadReceipt });',
        ]
      : []),
    "",
    "// Health check — used by @repo/database healthCheck() and load balancers",
    "http.route({",
    '  path: "/api/health",',
    '  method: "GET",',
    "  handler: httpAction(async () => {",
    "    return new Response(",
    '      JSON.stringify({ ok: true, timestamp: Date.now(), service: "convex" }),',
    '      { status: 200, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } },',
    "    );",
    "  }),",
    "});",
    "",
    "http.route({",
    '  path: "/api/health",',
    '  method: "OPTIONS",',
    "  handler: httpAction(async () => {",
    "    return new Response(null, {",
    "      status: 204,",
    "      headers: {",
    '        "Access-Control-Allow-Origin": "*",',
    '        "Access-Control-Allow-Methods": "GET, OPTIONS",',
    '        "Access-Control-Allow-Headers": "Content-Type, Authorization",',
    "      },",
    "    });",
    "  }),",
    "});",
    "",
    "// Provider webhooks are intentionally not mounted here. The framework route",
    "// owns raw-body signature verification before it calls Convex mutations.",
    "// A JSON-parsing Convex endpoint would create an unsigned bypass.",
    "",
    "export default http;",
    "",
  ].join("\n");
}
