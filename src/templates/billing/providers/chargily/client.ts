/**
 * Chargily client init — server-only guard + env + config.
 */
import { ChargilyClient, type ListResponse } from "@chargily/chargily-pay";
import { randomUUID } from "node:crypto";
import type { SubscriptionStatus } from "../interface.js";

export type ChargilyMode = "test" | "live";

export interface ChargilyProviderConfig {
  apiKey?: string;
  secretKey?: string;
  webhookSecret?: string;
  mode?: ChargilyMode;
  CHARGILY_API_KEY?: string;
  CHARGILY_SECRET_KEY?: string;
  CHARGILY_MODE?: string;
  chargilyApiKey?: string;
}

export function ensureServerOnly(): void {
  if (
    Reflect.get(globalThis, "window") !== undefined ||
    Reflect.get(globalThis, "document") !== undefined
  ) {
    throw new Error("CHARGILY_SERVER_ONLY: @chargily/chargily-pay must ONLY be used server-side.");
  }
}

function getEnvValue(key: string, fallback?: string): string | undefined {
  try {
    return typeof process === "undefined" ? fallback : (process.env[key] ?? fallback);
  } catch {
    return fallback;
  }
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * First value that is actually configured. `.env.local` always emits
 * CHARGILY_SECRET_KEY, so a plain `??` chain would let its REPLACE_WITH
 * placeholder shadow a real CHARGILY_WEBHOOK_SECRET.
 */
function configuredString(...values: Array<string | undefined>): string | undefined {
  return values.find(
    (value) => value !== undefined && value.length > 0 && !value.startsWith("REPLACE_WITH"),
  );
}

export function resolveChargilyConfig(config?: ChargilyProviderConfig | Record<string, unknown>) {
  const cfg = config ?? {};
  const apiKey =
    configuredString(
      optionalString(cfg.apiKey),
      optionalString(cfg.CHARGILY_API_KEY),
      optionalString(cfg.chargilyApiKey),
      getEnvValue("CHARGILY_API_KEY"),
    ) ?? "";
  const secretKey =
    configuredString(
      optionalString(cfg.secretKey),
      optionalString(cfg.webhookSecret),
      optionalString(cfg.CHARGILY_SECRET_KEY),
      getEnvValue("CHARGILY_SECRET_KEY"),
      getEnvValue("CHARGILY_WEBHOOK_SECRET"),
    ) ?? "";
  const modeRaw =
    optionalString(cfg.mode) ??
    optionalString(cfg.CHARGILY_MODE) ??
    getEnvValue("CHARGILY_MODE") ??
    "test";
  const mode: ChargilyMode = modeRaw === "live" ? "live" : "test";
  return { apiKey, secretKey, mode, getEnvValue };
}

export function getChargilyClient(
  config?: ChargilyProviderConfig | Record<string, unknown>,
): ChargilyClient {
  ensureServerOnly();
  const { apiKey, mode } = resolveChargilyConfig(config);
  if (!apiKey || apiKey.startsWith("REPLACE_WITH") || apiKey === "test_placeholder_key") {
    throw new Error(
      "CHARGILY_API_KEY missing or placeholder. Set a real key in .env.local server-only.",
    );
  }
  return new ChargilyClient({ api_key: apiKey, mode });
}

export function genId(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

/**
 * Walk every page of a Chargily list response before reconciling.
 *
 * The SDK only exposes `per_page`, but each response carries an absolute
 * `next_page_url`. Following it with the configured key keeps retries from
 * missing a remote customer/checkout created by an earlier attempt and
 * creating a duplicate. Pages are bounded and the URL must stay on the
 * provider origin that produced the first page.
 */
export async function collectChargilyPages<T>(
  firstPage: ListResponse<T>,
  apiKey: string,
  label: string,
): Promise<T[]> {
  const items = [...firstPage.data];
  let nextPageUrl = firstPage.next_page_url;
  const firstPageUrl = firstPage.first_page_url;
  let trustedOrigin: string | null = null;
  try {
    trustedOrigin = new URL(firstPageUrl).origin;
  } catch {
    trustedOrigin = null;
  }
  let pages = 1;
  while (nextPageUrl) {
    if (pages >= 20) throw new Error(`CHARGILY_PAGINATION_LIMIT: ${label}`);
    let url: URL;
    try {
      url = new URL(nextPageUrl, firstPageUrl);
    } catch {
      throw new Error(`CHARGILY_PAGINATION_URL_INVALID: ${label}`);
    }
    if (url.protocol !== "https:" || !trustedOrigin || url.origin !== trustedOrigin) {
      throw new Error(`CHARGILY_PAGINATION_ORIGIN_INVALID: ${label}`);
    }
    if (!apiKey || apiKey.startsWith("REPLACE_WITH")) {
      throw new Error(`CHARGILY_API_KEY_REQUIRED: ${label}`);
    }
    const response = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!response.ok) throw new Error(`CHARGILY_PAGINATION_FAILED: ${label} ${response.status}`);
    const page = (await response.json()) as ListResponse<T>;
    items.push(...page.data);
    nextPageUrl = page.next_page_url;
    pages += 1;
  }
  return items;
}

export function mapChargilyStatusToDomain(status?: string): SubscriptionStatus {
  switch (status) {
    case "paid":
    case "completed":
      return "active";
    case "pending":
    case "processing":
    case "open":
      return "incomplete";
    case "failed":
      return "past_due";
    case "canceled":
    case "cancelled":
      return "canceled";
    case "expired":
      return "expired";
    default:
      return "incomplete";
  }
}

export { getEnvValue };
