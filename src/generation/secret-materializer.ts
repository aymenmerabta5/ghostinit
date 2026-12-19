import { randomBytes } from "node:crypto";
import { chmod } from "node:fs/promises";
import { join } from "node:path";
import type {
  SecretMaterializationReceipt,
  SecretMaterializerPort,
} from "../application/ports/secret-materializer.js";
import type { SecretDestination, SelfIssuedSecretOperation } from "../domain/generation/types.js";
import { parseDotenvAssignments, replaceEffectiveDotenvAssignment } from "../lib/dotenv.js";
import { FsTransaction } from "../lib/fs.js";

export type SecretEntropy = (bytes: number, encoding: "base64url" | "hex") => string;

function defaultEntropy(bytes: number, encoding: "base64url" | "hex"): string {
  return randomBytes(bytes).toString(encoding);
}

/**
 * A destination value is replaceable only when it is absent, empty, or still
 * the generated `REPLACE_WITH_*` placeholder. Operator-supplied values are
 * authoritative and are never overwritten (the reconcile path applies the same
 * rule).
 */
function isPlaceholder(value: string | undefined): boolean {
  return (
    value === undefined ||
    value.trim().length === 0 ||
    /^REPLACE_WITH_[A-Z0-9_]+$/.test(value.trim())
  );
}

function readDotenvField(content: string, field: string): string | undefined {
  // Use the runtime's canonical parser so placeholder classification matches
  // how the value is actually loaded (quotes, comments, `export`, CRLF).
  return parseDotenvAssignments(content).get(field);
}

function readJsonField(content: string, field: string, path: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`Secret destination ${path} is not valid JSON`);
  }
  if (parsed === null || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error(`Secret destination ${path} must contain a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  if (!Object.prototype.hasOwnProperty.call(record, field)) {
    throw new Error(`Secret destination ${path} is missing JSON field ${field}`);
  }
  const value = record[field];
  return typeof value === "string" ? value : undefined;
}

function readDestinationField(content: string, destination: SecretDestination): string | undefined {
  return destination.format === "dotenv"
    ? readDotenvField(content, destination.field)
    : readJsonField(content, destination.field, destination.physicalPath);
}

function replaceDotenv(content: string, field: string, value: string, path: string): string {
  // Replace the occurrence the runtime parser reads (the last one); a
  // first-match replace could clobber an operator value while leaving a
  // duplicated placeholder effective.
  const result = replaceEffectiveDotenvAssignment(content, field, value);
  if (!result.replaced) {
    throw new Error(`Secret destination ${path} is missing ${field}`);
  }
  return result.content;
}

function replaceJsonField(content: string, field: string, value: string, path: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`Secret destination ${path} is not valid JSON`);
  }
  if (parsed === null || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error(`Secret destination ${path} must contain a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  if (!Object.prototype.hasOwnProperty.call(record, field)) {
    throw new Error(`Secret destination ${path} is missing JSON field ${field}`);
  }
  record[field] = value;
  return `${JSON.stringify(record, null, 2)}\n`;
}

/**
 * Filesystem adapter invoked only after candidate installation and verification.
 *
 * When the caller supplies a transaction, materialization stages its writes in
 * that shared transaction and leaves commit/rollback to the owner. This keeps
 * secret bytes inside the same rollback boundary as the files that surround
 * them: a later failure restores the placeholder file instead of refusing to
 * undo a file whose bytes changed outside the transaction.
 */
export class FileSecretMaterializer implements SecretMaterializerPort {
  readonly #root: string;
  readonly #entropy: SecretEntropy;
  readonly #transaction?: FsTransaction;

  constructor(root: string, entropy: SecretEntropy = defaultEntropy, transaction?: FsTransaction) {
    this.#root = root;
    this.#entropy = entropy;
    this.#transaction = transaction;
  }

  async materialize(
    operations: readonly SelfIssuedSecretOperation[],
  ): Promise<SecretMaterializationReceipt> {
    const contentByPath = new Map<string, string>();
    const touched = new Set<string>();
    const ownsTransaction = this.#transaction === undefined;
    const tx = this.#transaction ?? new FsTransaction(this.#root);
    try {
      for (const operation of operations) {
        const destinations: Array<{ destination: SecretDestination; content: string }> = [];
        const realValues = new Set<string>();
        for (const destination of operation.destinations) {
          let content = contentByPath.get(destination.physicalPath);
          if (content === undefined) {
            content = await tx.readText(destination.physicalPath);
            if (content === undefined) {
              throw new Error(
                `Secret destination ${destination.physicalPath} is missing during materialization`,
              );
            }
          }
          const current = readDestinationField(content, destination);
          if (!isPlaceholder(current) && current !== undefined) realValues.add(current);
          destinations.push({ destination, content });
        }
        if (realValues.size > 1) {
          throw new Error(
            `Secret destinations contain inconsistent existing values for ${operation.reference}`,
          );
        }
        const pending = destinations.filter(({ destination, content }) =>
          isPlaceholder(readDestinationField(content, destination)),
        );
        if (pending.length === 0) continue;
        const value =
          realValues.values().next().value ?? this.#entropy(operation.bytes, operation.encoding);
        for (const { destination } of pending) {
          const latest =
            contentByPath.get(destination.physicalPath) ??
            (await tx.readText(destination.physicalPath));
          if (latest === undefined) {
            throw new Error(
              `Secret destination ${destination.physicalPath} disappeared during materialization`,
            );
          }
          const updated =
            destination.format === "dotenv"
              ? replaceDotenv(latest, destination.field, value, destination.physicalPath)
              : replaceJsonField(latest, destination.field, value, destination.physicalPath);
          contentByPath.set(destination.physicalPath, updated);
          touched.add(destination.physicalPath);
        }
      }
      for (const [path, content] of contentByPath) await tx.write(path, content);
      if (!ownsTransaction) {
        // The caller commits the shared transaction. Its staged files are
        // created owner-only (0o600), so the committed inode keeps that mode.
        return { references: operations.map(({ reference }) => reference).sort() };
      }
      await tx.commit();
      // Secret-bearing local files are owner-only where the platform supports
      // POSIX permission bits. Failure is surfaced rather than silently leaving
      // a broader mode behind.
      await Promise.all(
        [...touched].map((path) => chmod(join(this.#root, ...path.split("/")), 0o600)),
      );
      return { references: operations.map(({ reference }) => reference).sort() };
    } catch (error) {
      // Never hide partial compensation: FsRollbackError contains the paths an
      // operator must recover and therefore supersedes the materialization
      // error when rollback itself cannot complete. A caller-owned transaction
      // is rolled back by its owner with the rest of the operation.
      if (ownsTransaction) await tx.rollback();
      throw error;
    }
  }
}
