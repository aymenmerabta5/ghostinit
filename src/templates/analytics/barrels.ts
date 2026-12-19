// Explicit named re-exports only: `export *` hides accidental API growth and
// collides silently when two modules export the same name.
const TYPES_BARREL = `export type {
  AnalyticsContext,
  AnalyticsEventName,
  CaptureOptions,
  EventProperties,
  Experiment,
  ExperimentKey,
  ExperimentVariant,
  FeatureFlagKey,
  FeatureFlagValue,
  Group,
  GroupTraits,
  GroupType,
  IdentifyOptions,
  UserTraits,
} from "./types.js";`;

function eventsBarrel(directory = "./shared/"): string {
  return `export {
  AuthEvents,
  BillingEvents,
  ExperimentEvents,
  ProductEvents,
  createEvent,
  type AnalyticsEvent,
} from "${directory}events.js";`;
}

function propertiesBarrel(directory = "./shared/"): string {
  return `export {
  DefaultSuperProps,
  buildEventProperties,
  buildSuperProperties,
  getBrowserProperties,
  getUtmProperties,
} from "${directory}properties.js";`;
}

function consentBarrel(directory = "./shared/"): string {
  return `export type { ConsentCategory, ConsentState, ConsentStatus } from "${directory}consent.js";
export {
  getConsentState,
  hasConsent,
  isConsentRequired,
  onConsentChange,
  optIn,
  optOut,
  resetConsent,
  setConsent,
} from "${directory}consent.js";`;
}

const MOCKS_BARREL = `export {
  createMockPostHogClient,
  createMockServerClient,
  mockFeatureFlags,
  type MockPostHogClient,
} from "./testing/mocks.js";`;

const SERVER_CONFIG_BARREL = (path: string) => `export type { AnalyticsConfig } from "${path}";
export { getAnalyticsConfig, getClientAnalyticsConfig, isAnalyticsEnabled } from "${path}";`;

const SERVER_RUNTIME_BARREL = `export {
  alias,
  aliasServerUser,
  analytics,
  capture,
  captureServerEvent,
  flush,
  getAllFlags,
  getFeatureFlag,
  getFeatureFlagPayload,
  getPayload,
  getPostHogServer,
  groupIdentify,
  groupIdentifyServer,
  identify,
  identifyServerUser,
  isFeatureEnabled,
  shutdown,
  type PostHogServerClient,
  type ServerCaptureOptions,
  type ServerIdentifyOptions,
} from "./posthog-server.js";
export {
  anonymize,
  anonymizeEmail,
  buildContext,
  buildServerContext,
  extractDistinctId,
  getClientIp,
  maskPII,
} from "./utils.js";
export {
  getBootstrapFeatureFlags,
  getBootstrapForAnonymous,
  getBootstrapForUser,
  type BootstrapPayload,
} from "./bootstrap.js";`;

export function monorepoRootIndexContent(): string {
  return `// Default barrel — environment-neutral analytics contracts and helpers.
// Import runtime implementations explicitly from @repo/analytics/client or
// @repo/analytics/server so client bundles can never traverse server modules.
${TYPES_BARREL}
${eventsBarrel()}
${propertiesBarrel()}
${consentBarrel()}
${MOCKS_BARREL}
`;
}

export function monorepoClientIndexContent(): string {
  return `"use client";

export {
  captureClientEvent,
  getPostHogClient,
  identifyClientUser,
  initPostHogClient,
  resetClient,
} from "./posthog-client.js";
export {
  PostHogContext,
  PostHogProvider,
  usePostHogContext,
  type PostHogContextValue,
  type PostHogProviderProps,
} from "./provider.js";
export { PostHogPageView, usePostHogPageViewTracker } from "./pageview.js";
export {
  useActiveFeatureFlags,
  useAnalytics,
  useExperiment,
  useFeatureFlag,
  useFeatureFlagEnabled,
  useFeatureFlagPayload,
  useFeatureFlags,
  useFeatureFlagVariant,
  usePostHog,
  type UseExperimentResult,
} from "./hooks.js";
export {
  ConsentBanner,
  ExperimentGate,
  FeatureFlagGate,
  FeatureFlagsDebug,
  PostHogToolbar,
  type ConsentBannerProps,
  type ExperimentGateProps,
  type FeatureFlagGateProps,
} from "./components.js";
`;
}

export function monorepoServerIndexContent(): string {
  return `import "server-only";

${SERVER_CONFIG_BARREL("../config.js")}
${SERVER_RUNTIME_BARREL}
`;
}

export function monorepoSharedBarrel(): string {
  return `${eventsBarrel("./")}
${propertiesBarrel("./")}
${consentBarrel("./")}
`;
}

export function singleRootIndexContent(): string {
  return `${SERVER_CONFIG_BARREL("./config.js")}
${TYPES_BARREL}
${eventsBarrel()}
${propertiesBarrel()}
${consentBarrel()}
${SERVER_RUNTIME_BARREL}
${MOCKS_BARREL}`;
}

export function singleComponentsIndexContent(): string {
  // Explicit re-exports: both posthog-provider and posthog-pageview export
  // PostHogPageView, and `export *` made that ambiguous (TS2308). The dedicated
  // pageview module is the canonical one.
  return `"use client";

export {
  PostHogProvider,
  PostHogContext,
  usePostHogContext,
  useFeatureFlag,
  useFeatureFlagEnabled,
  useFeatureFlagPayload,
  useActiveFeatureFlags,
  useExperiment,
} from "./posthog-provider.js";
export { PostHogPageView } from "./posthog-pageview.js";
export { FeatureFlagGate, ExperimentGate, PostHogToolbar } from "./feature-flag-gate.js";
`;
}

export function webComponentsAnalyticsReadme(): string {
  return `# Analytics components

- posthog-provider.tsx — PostHogProvider wrapping app, bootstraps flags via SSR.
- posthog-pageview.tsx — captures $pageview on pathname/search changes.
- Feature flag gates, experiment gates, toolbar debug, consent banner.

Usage monorepo:

\`\`\`tsx
import { PostHogProvider } from "@repo/analytics/client";
import { PostHogPageView } from "@repo/analytics/client";

<PostHogProvider bootstrapFlags={flags} distinctId={userId}>
  <PostHogPageView />
  {children}
</PostHogProvider>
\`\`\`

Proxy: Client sends to /api/ingest, which proxies to PostHog with SSRF allowlist.
`;
}
