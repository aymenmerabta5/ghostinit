import { describe, it, expect } from "bun:test";
import { looksLikeSecret, redact, redactSecretValues, Logger } from "../../src/lib/logger";

describe("logger redaction", () => {
  it("detects secret-like keys via substring matching", () => {
    expect(looksLikeSecret("secret")).toBe(true);
    expect(looksLikeSecret("authToken")).toBe(true);
    expect(looksLikeSecret("refresh_token")).toBe(true);
    expect(looksLikeSecret("password")).toBe(true);
    expect(looksLikeSecret("apiKey")).toBe(true);
    expect(looksLikeSecret("bearer")).toBe(true);
    expect(looksLikeSecret("cookie")).toBe(true);
    expect(looksLikeSecret("credential")).toBe(true);
    expect(looksLikeSecret("accessKey")).toBe(true);
  });

  it("redacts secret-like values", () => {
    expect(redact("abc123-def456-ghi789", "secret")).toBe("***");
    expect(redact("abc123-def456-ghi789", "password")).toBe("***");
  });

  it("redacts URL query tokens and credentials", () => {
    const url = "https://user:pass@example.com/api?token=abc&secret=def&other=ok";
    const result = redact(url, "url");
    expect(result).not.toContain("abc");
    expect(result).not.toContain("def");
    expect(result).not.toContain("pass");
    expect(result).toContain("other=ok");
  });

  it("does not redact non-secret values", () => {
    expect(redact("hello", "message")).toBe("hello");
    expect(redact("http://example.com?foo=bar", "url")).toBe("http://example.com?foo=bar");
  });

  it("redacts nested objects recursively", () => {
    const result = redact(
      { user: "alice", secret: "shh", nested: { password: "pw" } },
      "root",
    ) as Record<string, unknown>;
    expect(result.user).toBe("alice");
    expect(result.secret).toBe("***");
    expect((result.nested as Record<string, unknown>).password).toBe("***");
  });

  it("Logger output does not leak secret values", () => {
    const lines: string[] = [];
    const logger = new Logger({
      out: (chunk: string) => {
        lines.push(chunk);
        return true;
      },
    });
    logger.info("test", { secret: "leak", url: "https://x:y@host?token=z" });
    const output = lines.join("");
    expect(output).not.toContain("leak");
    expect(output).not.toContain("token=z");
    expect(output).toContain('"secret":"***"');
  });

  // Key-based redaction alone misses a credential carried under a benign key or
  // interpolated into the message — which is how provider error text leaks.
  it("redacts secret-SHAPED values even under a harmless key", () => {
    const result = redact({ note: "using sk_live_abcdef1234567890 now" }) as Record<
      string,
      unknown
    >;
    expect(result.note).not.toContain("sk_live_abcdef1234567890");
    expect(result.note).toContain("***");
  });

  it("redacts credentials embedded in a connection string", () => {
    const result = redact({ dsn: "postgres://admin:hunter2@db.internal:5432/app" }) as Record<
      string,
      unknown
    >;
    expect(result.dsn).not.toContain("hunter2");
  });

  it("redacts secrets interpolated into the log MESSAGE, not just meta", () => {
    const lines: string[] = [];
    const logger = new Logger({
      out: (chunk: string) => {
        lines.push(chunk);
        return true;
      },
    });
    logger.error("stripe rejected key sk_test_9f8e7d6c5b4a3210 during checkout");
    const output = lines.join("");
    expect(output).not.toContain("sk_test_9f8e7d6c5b4a3210");
    expect(output).toContain("***");
  });

  it("redacts opaque credentials inside URL prose and loose assignments", () => {
    const message =
      "upstream failed: https://alice:inline-password-value@example.test/callback?token=inline-query-value&status=ok; client_secret=loose-secret-value";
    const result = String(redact(message, "message"));

    for (const secret of [
      "alice",
      "inline-password-value",
      "inline-query-value",
      "loose-secret-value",
    ]) {
      expect(result).not.toContain(secret);
    }
    expect(result).toContain("status=ok");
  });

  it("redacts embedded opaque URL credentials from logger messages", () => {
    const lines: string[] = [];
    const logger = new Logger({
      out: (chunk: string) => {
        lines.push(chunk);
        return true;
      },
    });
    logger.warn(
      "request https://example.test/callback?access_token=opaque-value&attempt=2 failed; password=loose-value",
    );
    const output = lines.join("");
    expect(output).not.toContain("opaque-value");
    expect(output).not.toContain("loose-value");
    expect(output).toContain("attempt=2");
  });

  it("does not infinitely recurse on circular structures", () => {
    const circular: Record<string, unknown> = { name: "root" };
    circular.self = circular;
    const result = redact(circular) as Record<string, unknown>;
    expect(result.name).toBe("root");
    expect(result.self).toBe("[Circular]");
  });

  // Key-based redaction used to apply only to string leaves, so an object or
  // array under a secret-named key escaped with its contents intact.
  it("redacts every scalar leaf under a secret-named key while keeping structure", () => {
    const result = redact({
      secret: { value: "hunter2" },
      apiKeys: ["opaque"],
      token: 42,
      password: null,
      secretOperations: [],
    }) as Record<string, unknown>;
    expect(result.secret).toEqual({ value: "***" });
    expect(result.apiKeys).toEqual(["***"]);
    expect(result.token).toBe("***");
    expect(result.password).toBeNull();
    // Structural metadata keeps its shape so empty plan fields stay readable.
    expect(result.secretOperations).toEqual([]);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("opaque");
  });

  it("keeps secret-operation metadata readable while masking real secret subtrees", () => {
    const result = redact({
      secretOperations: [
        {
          kind: "generate-self-issued",
          reference: "auth.session-secret",
          destinations: [
            { physicalPath: ".env.local", format: "dotenv", field: "BETTER_AUTH_SECRET" },
          ],
        },
      ],
      secretReferences: ["auth.session-secret"],
      secret: { value: "hunter2" },
    }) as Record<string, unknown>;

    const operations = result.secretOperations as Array<Record<string, any>>;
    expect(operations[0].reference).toBe("auth.session-secret");
    expect(operations[0].destinations[0].physicalPath).toBe(".env.local");
    expect(operations[0].destinations[0].field).toBe("BETTER_AUTH_SECRET");
    expect(result.secretReferences).toEqual(["auth.session-secret"]);
    // A genuinely secret-named subtree stays masked, including nested values.
    expect(result.secret).toEqual({ value: "***" });
  });

  it("keeps a secretOperations container masked when an ancestor is secret", () => {
    const result = redact({
      secret: { secretOperations: [{ reference: "auth.session-secret" }] },
    }) as Record<string, any>;
    expect(result.secret.secretOperations[0].reference).toBe("***");
  });

  it("never silences errors with --quiet", () => {
    const lines: string[] = [];
    const logger = new Logger({
      quiet: true,
      out: (chunk: string) => {
        lines.push(chunk);
        return true;
      },
    });
    logger.debug("debug detail");
    logger.info("progress");
    logger.warn("warning");
    logger.error("fatal failure");
    const output = lines.join("");
    expect(output).toContain("fatal failure");
    expect(output).not.toContain("progress");
    expect(output).not.toContain("warning");
    expect(output).not.toContain("debug detail");
  });

  it("redacts JSON-quoted assignments, plain and escaped", () => {
    expect(redactSecretValues('{"password":"hunter2"}')).not.toContain("hunter2");
    expect(redactSecretValues('{\\"password\\":\\"hunter2\\"}')).not.toContain("hunter2");
    const multi = redactSecretValues('{"user":"alice","apiKey":"sk_live_abcdef1234567890"}');
    expect(multi).not.toContain("sk_live_abcdef1234567890");
    expect(multi).toContain("alice");
  });

  it("does not let a section header swallow the next line's key as its value", () => {
    // Regression: separator whitespace crossed the newline, so `config:`
    // consumed `password` as its value and `hunter2` was never scanned.
    expect(redactSecretValues("config:\n  password: hunter2")).not.toContain("hunter2");
    expect(redactSecretValues("config:\n  token = abc123")).not.toContain("abc123");
    // Same-line headers must also stay in the scan for the following assignment.
    expect(redactSecretValues("config: password: hunter2")).not.toContain("hunter2");
    expect(redactSecretValues("retained:\n  name: alice")).toBe("retained:\n  name: alice");
  });

  it("redacts nested JSON structures under secret-named keys", () => {
    const nested = redactSecretValues('{"secret": {"value": "hunter2"}}');
    expect(nested).not.toContain("hunter2");
    expect(nested).toContain('"secret"');
    const array = redactSecretValues('{"apiKeys": ["opaque-one", "opaque-two"]}');
    expect(array).not.toContain("opaque-one");
    expect(array).not.toContain("opaque-two");
    const escaped = redactSecretValues('{\\"token\\": {\\"nested\\": \\"opaque-three\\"}}');
    expect(escaped).not.toContain("opaque-three");
    // Benign structures stay readable.
    expect(redactSecretValues('{"config": {"retries": 3}}')).toBe('{"config": {"retries": 3}}');
  });

  it("serializes bigint and keeps Map, Set and Error informative", () => {
    expect(redact(10n)).toBe("10");
    expect(redact(10n, "token")).toBe("***");
    expect(() => JSON.stringify(redact({ count: 10n }))).not.toThrow();

    const map = redact(
      new Map<string, unknown>([
        ["user", "alice"],
        ["password", "hunter2"],
      ]),
    ) as Record<string, unknown>;
    expect(map.user).toBe("alice");
    expect(map.password).toBe("***");

    const set = redact(new Set(["alice", "sk_live_abcdef1234567890"])) as unknown[];
    expect(set[0]).toBe("alice");
    expect(set[1]).toBe("***");

    const error = redact(new Error("rejected sk_live_abcdef1234567890")) as Record<string, unknown>;
    expect(error.name).toBe("Error");
    expect(String(error.message)).not.toContain("sk_live_abcdef1234567890");
    expect(String(error.message)).toContain("***");
    expect(redact(new Error("hunter2"), "secret")).toEqual({ name: "Error", message: "***" });
  });

  it("redacts HTTP Basic credentials", () => {
    expect(redactSecretValues("Authorization: Basic dXNlcjpwYXNz")).not.toContain("dXNlcjpwYXNz");
    expect(redactSecretValues("authorization=Basic dXNlcjpwYXNz")).not.toContain("dXNlcjpwYXNz");
    expect(redactSecretValues("sent Basic dXNlcjpwYXNz upstream")).not.toContain("dXNlcjpwYXNz");
  });

  it("redacts PEM private-key blocks", () => {
    const pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n-----END RSA PRIVATE KEY-----";
    expect(redactSecretValues(pem)).toBe("***");
    expect(redactSecretValues(`before ${pem} after`)).toBe("before *** after");
    const openSsh =
      "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXk\n-----END OPENSSH PRIVATE KEY-----";
    expect(redactSecretValues(openSsh)).toBe("***");
  });

  it("does not over-match ordinary prose", () => {
    expect(redactSecretValues("Basic authentication failed for the user")).toBe(
      "Basic authentication failed for the user",
    );
    expect(redactSecretValues("Basic Auth is enabled")).toBe("Basic Auth is enabled");
    expect(redactSecretValues("status=ok, name=alice")).toBe("status=ok, name=alice");
    expect(redactSecretValues("error: something failed at 12:30")).toBe(
      "error: something failed at 12:30",
    );
  });

  it("redacts assignment keys that start with a digit or underscore, or are long", () => {
    expect(redactSecretValues("2fa_secret=hunter2")).not.toContain("hunter2");
    expect(redactSecretValues("_secret=hunter2")).not.toContain("hunter2");
    expect(redactSecretValues(`${"a".repeat(70)}_secret=hunter2`)).not.toContain("hunter2");
    expect(redactSecretValues("2fa_secret: { value: hunter2 }")).not.toContain("hunter2");
  });

  it("redacts secret-shaped object and Map keys", () => {
    const object = redact({ sk_live_abcdef1234567890: "visible" }) as Record<string, unknown>;
    expect(JSON.stringify(object)).not.toContain("sk_live_abcdef1234567890");
    const map = redact(
      new Map<string, unknown>([["sk_live_abcdef1234567890", "visible"]]),
    ) as Record<string, unknown>;
    expect(JSON.stringify(map)).not.toContain("sk_live_abcdef1234567890");
  });
});
