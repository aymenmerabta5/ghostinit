import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { MAX_DOTENV_FILE_BYTES, parseDotenvAssignments } from "../../lib/dotenv.js";
import { ExitCode, GhostinitError } from "../../lib/errors.js";

export { parseDotenvLine as parseEnvLine } from "../../lib/dotenv.js";

export const SECRET_ENV_KEYS = [
  "BETTER_AUTH_SECRET",
  "POSTGRES_PASSWORD",
  "DATABASE_URL",
  "DATABASE_SSL_CA",
];

const plainSecretsCache: Record<string, string> = {};

export function clearSecretCache(): void {
  for (const k of Object.keys(plainSecretsCache)) delete plainSecretsCache[k];
}

export function getPlainSecret(key: string): string | undefined {
  return plainSecretsCache[key];
}

export function getAllPlainSecrets(): Record<string, string> {
  return { ...plainSecretsCache };
}

export interface EnvLoadError {
  file: string;
  message: string;
}

export interface LoadEnvMapOptions {
  cloudflare?: boolean;
  /**
   * Report a file that exists but cannot be read. Without a handler the error
   * is thrown: only ENOENT means "no file to load".
   */
  onError?: (error: EnvLoadError) => void;
}

export async function loadEnvMap(
  root: string,
  options: LoadEnvMapOptions = {},
): Promise<Record<string, string>> {
  const vars: Record<string, string> = {};
  clearSecretCache();
  const environmentFiles = options.cloudflare
    ? [".dev.vars"]
    : [".env", ".env.development", ".env.production", ".env.local"];
  for (const fileName of environmentFiles) {
    try {
      const path = join(root, fileName);
      const metadata = await lstat(path);
      if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size > MAX_DOTENV_FILE_BYTES)
        continue;
      const raw = await readFile(path, "utf-8");
      for (const [key, value] of parseDotenvAssignments(raw)) {
        if (SECRET_ENV_KEYS.includes(key)) {
          vars[`${key}_LENGTH`] = String(value.length);
          plainSecretsCache[key] = value;
        } else {
          vars[key] = value;
        }
      }
    } catch (error) {
      if ((error as { code?: string })?.code === "ENOENT") continue;
      const detail: EnvLoadError = {
        file: fileName,
        message: error instanceof Error ? error.message : String(error),
      };
      if (options.onError) {
        options.onError(detail);
        continue;
      }
      throw new GhostinitError(
        `Unable to read environment file ${fileName}: ${detail.message}`,
        ExitCode.GENERAL_ERROR,
        { path: join(root, fileName), cause: detail.message },
      );
    }
  }

  const runtimeOverrideKeys = [
    "APP_NAME",
    "BETTER_AUTH_URL",
    "NEXT_PUBLIC_APP_URL",
    "VITE_APP_URL",
    "EXPO_PUBLIC_APP_URL",
    "EXPO_PUBLIC_API_URL",
    "EXPO_PUBLIC_CONVEX_URL",
    "CONVEX_DEPLOYMENT",
    "CONVEX_URL",
    "CONVEX_SITE_URL",
    "NEXT_PUBLIC_CONVEX_URL",
    "VITE_CONVEX_URL",
    "POSTGRES_DB",
    "POSTGRES_HOST",
    "POSTGRES_PORT",
    "POSTGRES_USER",
    "DATABASE_SSL",
    "DATABASE_POOL_SIZE",
    "DATABASE_URL",
    "POSTGRES_PASSWORD",
    "BETTER_AUTH_SECRET",
    "DATABASE_SSL_CA",
  ];
  for (const key of runtimeOverrideKeys) {
    const envValue = process.env[key];
    if (envValue !== undefined) {
      if (SECRET_ENV_KEYS.includes(key)) {
        vars[`${key}_LENGTH`] = String(envValue.length);
        plainSecretsCache[key] = envValue;
      } else {
        vars[key] = envValue;
      }
    }
  }
  return vars;
}
