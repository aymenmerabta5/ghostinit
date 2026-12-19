import { describe, expect, test } from "bun:test";
import {
  assertReleaseAgeExceptions,
  supplyChain,
  type ReleaseAgeException,
} from "../../packages/versions/src/index.js";

const base: ReleaseAgeException = {
  package: "example",
  version: "2.0.1",
  supersedes: "2.0.0",
  appliesTo: ["expo"],
  justification: "advisory",
  advisories: ["GHSA-aaaa-bbbb-cccc"],
  reason: "Fixes a reviewed advisory while the patched release is young.",
  expiresAt: "2027-01-01T00:00:00.000Z",
};

const rejects = (exception: Partial<ReleaseAgeException>, message: RegExp) =>
  expect(() => assertReleaseAgeExceptions([{ ...base, ...exception }])).toThrow(message);

describe("release-age exception policy", () => {
  test("the shipped policy is valid and starts with no exceptions", () => {
    expect(() => assertReleaseAgeExceptions(supplyChain.releaseAgeExceptions)).not.toThrow();
    expect(supplyChain.releaseAgeExceptions).toEqual([]);
  });

  test("accepts an exact advisory exception and a deprecated-successor exception", () => {
    expect(() => assertReleaseAgeExceptions([base])).not.toThrow();
    expect(() =>
      assertReleaseAgeExceptions([
        {
          ...base,
          justification: "deprecated",
          advisories: [],
          reason: "Upstream deprecated every release before the successor.",
        },
      ]),
    ).not.toThrow();
  });

  test("rejects non-exact or non-advancing supersede targets", () => {
    rejects({ version: "^2.0.1" }, /exact x\.y\.z/);
    rejects({ supersedes: "2.0.1" }, /must supersede an older release/);
    rejects({ supersedes: "2.1.0" }, /must supersede an older release/);
  });

  test("rejects duplicate, unscoped or unknown targets", () => {
    rejects({ appliesTo: [] }, /unique app targets/);
    rejects({ appliesTo: ["expo", "expo"] }, /unique app targets/);
    rejects(
      { appliesTo: ["mobile" as ReleaseAgeException["appliesTo"][number]] },
      /unknown target/,
    );
    expect(() => assertReleaseAgeExceptions([base, { ...base, appliesTo: ["electron"] }])).toThrow(
      /Duplicate release-age exception/,
    );
  });

  test("rejects an advisory exception without advisories, a bad expiry, or no reason", () => {
    rejects({ advisories: [] }, /needs the advisories/);
    rejects({ expiresAt: "not-a-date" }, /invalid expiry/);
    rejects({ reason: "  " }, /needs a reason/);
  });

  test("an expired exception remains a valid immutable pin", () => {
    expect(() =>
      assertReleaseAgeExceptions([{ ...base, expiresAt: "2020-01-01T00:00:00.000Z" }]),
    ).not.toThrow();
  });
});
