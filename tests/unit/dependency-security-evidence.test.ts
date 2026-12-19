import { describe, expect, test } from "bun:test";
import { hashContent } from "../../src/lib/checksum.js";
import { parseSecurityLockEvidence } from "../../src/lib/dependency-security/evidence.js";
import type { DependencySecurityPolicy } from "../../src/lib/dependency-security/runtime-types.js";
import { runtime } from "../../packages/versions/src/index.js";
import { testIntegrity } from "../helpers/dependency-security-runtime.js";

const HOUR = 60 * 60 * 1000;
const exception = {
  package: "young-child",
  version: "2.0.0",
  expiresAt: new Date(Date.now() + 24 * HOUR).toISOString(),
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
    const now = Date.now();
    const result = parse(
      evidence(new Date(now - 1_000).toISOString(), [
        {
          package: "young-child",
          version: "2.0.0",
          publishedAt: new Date(now - 24 * HOUR).toISOString(),
        },
      ]),
    );
    expect(result.releases[0].package).toBe("young-child");
  });

  test("rejects a young release with no exception", () => {
    const now = Date.now();
    expect(() =>
      parse(
        evidence(new Date(now - 1_000).toISOString(), [
          {
            package: "other-child",
            version: "2.0.0",
            publishedAt: new Date(now - 24 * HOUR).toISOString(),
          },
        ]),
      ),
    ).toThrow("younger than policy allows");
  });

  test("rejects an unreviewed version of an excepted package", () => {
    const now = Date.now();
    expect(() =>
      parse(
        evidence(new Date(now - 1_000).toISOString(), [
          {
            package: "young-child",
            version: "2.0.1",
            publishedAt: new Date(now - 24 * HOUR).toISOString(),
          },
        ]),
      ),
    ).toThrow("younger than policy allows");
  });

  test("keeps historical evidence valid after the exception expires once the release matures", () => {
    const now = Date.now();
    const day = 24 * HOUR;
    const expiredPolicy: DependencySecurityPolicy = {
      ...policy,
      releaseAgeExceptions: [{ ...exception, expiresAt: new Date(now - 10 * day).toISOString() }],
    };
    const result = parse(
      evidence(new Date(now - 20 * day).toISOString(), [
        {
          package: "young-child",
          version: "2.0.0",
          publishedAt: new Date(now - 22 * day).toISOString(),
        },
      ]),
      expiredPolicy,
    );
    expect(result.auditedAt).toBe(new Date(now - 20 * day).toISOString());
  });

  test("rejects an exception expired now even when it was live at audit time", () => {
    const now = Date.now();
    const expiredPolicy: DependencySecurityPolicy = {
      ...policy,
      releaseAgeExceptions: [{ ...exception, expiresAt: new Date(now - 2_000).toISOString() }],
    };
    expect(() =>
      parse(
        // Audited while the exception was still live, but the release is young
        // now and the exception has expired: the auditor rejects it today.
        evidence(new Date(now - 3_000).toISOString(), [
          {
            package: "young-child",
            version: "2.0.0",
            publishedAt: new Date(now - 24 * HOUR).toISOString(),
          },
        ]),
        expiredPolicy,
      ),
    ).toThrow("younger than policy allows");
  });
});
