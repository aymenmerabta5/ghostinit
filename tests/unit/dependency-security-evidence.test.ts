import { describe, expect, test } from "bun:test";
import { hashContent } from "../../src/lib/checksum.js";
import { parseSecurityLockEvidence } from "../../src/lib/dependency-security/evidence.js";
import type { DependencySecurityPolicy } from "../../src/lib/dependency-security/runtime-types.js";
import { runtime } from "../../packages/versions/src/index.js";
import { testIntegrity } from "../helpers/dependency-security-runtime.js";

const exception = {
  package: "young-child",
  version: "2.0.0",
  expiresAt: "2026-12-19T00:00:00.000Z",
} as const;

const policy: DependencySecurityPolicy = {
  expectedBunVersion: runtime.bun,
  minimumReleaseAgeSeconds: 604800,
  releaseAgeExceptions: [exception],
  auditScriptContent: "// unused\n",
  patchedAdvisories: [],
};

function evidence(
  auditedAt: string,
  releases: Array<{ package: string; version: string; publishedAt: string }>,
): string {
  return JSON.stringify({
    schemaVersion: 1,
    registry: "https://registry.npmjs.org",
    minimumReleaseAgeSeconds: policy.minimumReleaseAgeSeconds,
    auditedAt,
    lockSha256: hashContent("lock"),
    releases: releases.map((release) => ({ ...release, integrity: testIntegrity })),
  });
}

function parse(source: string, activePolicy = policy) {
  return parseSecurityLockEvidence(source, "lock", activePolicy);
}

describe("dependency-security lock evidence release age", () => {
  test("accepts a release covered by the exact reviewed exception", () => {
    const result = parse(
      evidence("2026-12-04T00:00:00.000Z", [
        { package: "young-child", version: "2.0.0", publishedAt: "2026-12-01T00:00:00.000Z" },
      ]),
    );
    expect(result.releases[0].package).toBe("young-child");
  });

  test("rejects a young release with no exception", () => {
    expect(() =>
      parse(
        evidence("2026-12-04T00:00:00.000Z", [
          { package: "other-child", version: "2.0.0", publishedAt: "2026-12-01T00:00:00.000Z" },
        ]),
      ),
    ).toThrow("younger than policy allows");
  });

  test("rejects an unreviewed version of an excepted package", () => {
    expect(() =>
      parse(
        evidence("2026-12-04T00:00:00.000Z", [
          { package: "young-child", version: "2.0.1", publishedAt: "2026-12-01T00:00:00.000Z" },
        ]),
      ),
    ).toThrow("younger than policy allows");
  });

  test("keeps historical evidence valid after the exception expires once the release matures", () => {
    const expiredPolicy: DependencySecurityPolicy = {
      ...policy,
      releaseAgeExceptions: [{ ...exception, expiresAt: "2026-11-22T00:00:00.000Z" }],
    };
    const result = parse(
      evidence("2026-11-24T00:00:00.000Z", [
        { package: "young-child", version: "2.0.0", publishedAt: "2026-11-20T00:00:00.000Z" },
      ]),
      expiredPolicy,
    );
    expect(result.auditedAt).toBe("2026-11-24T00:00:00.000Z");
  });

  test("rejects an expired exception while the release is still young", () => {
    // Anchor to the real clock: the release must still be inside the age window
    // *now*, otherwise the documented "matured release stays valid" rule applies.
    const now = Date.now();
    const expiredPolicy: DependencySecurityPolicy = {
      ...policy,
      releaseAgeExceptions: [{ ...exception, expiresAt: new Date(now - 2_000).toISOString() }],
    };
    expect(() =>
      parse(
        evidence(new Date(now - 1_000).toISOString(), [
          {
            package: "young-child",
            version: "2.0.0",
            publishedAt: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
          },
        ]),
        expiredPolicy,
      ),
    ).toThrow("younger than policy allows");
  });
});
