import type { DependencySecurityPolicy } from "../../lib/dependency-security/runtime-types.js";
import { dependencyOverrides, runtime, supplyChain } from "../versions.js";
import { OPENNEXT_AWS_WINDOWS_PATCH_VERSION } from "../root/cloudflare.js";
import {
  BRACES_PATCH_ADVISORIES,
  BRACES_PATCH_KEY,
  dependencyAuditScriptContent,
  IMAGE_SIZE_PATCH_ADVISORIES,
  IMAGE_SIZE_PATCH_KEY,
  selectedReleaseAgeExceptions,
} from "./dependency-audit-policy.js";

/** The host and generated runner receive the compiler's exact reviewed audit policy. */
export function dependencySecurityPolicy(
  hasImageSizePatch: boolean,
  hasOpenNextPatch = false,
  hasExpoToolchainPatches = false,
  hasElectronToolchainPatches = false,
  hasCloudflareDeploy = false,
): DependencySecurityPolicy {
  const releaseAgeExceptions = selectedReleaseAgeExceptions({
    expo: hasExpoToolchainPatches,
    electron: hasElectronToolchainPatches,
    cloudflare: hasCloudflareDeploy,
  });
  return {
    expectedBunVersion: runtime.bun,
    minimumReleaseAgeSeconds: supplyChain.minimumReleaseAgeSeconds,
    releaseAgeExceptions,
    auditScriptContent: dependencyAuditScriptContent(
      hasImageSizePatch,
      hasOpenNextPatch,
      hasExpoToolchainPatches,
      releaseAgeExceptions,
    ),
    patchedAdvisories: [
      ...(hasImageSizePatch
        ? IMAGE_SIZE_PATCH_ADVISORIES.map((id) => ({ package: "image-size", id }))
        : []),
      ...(hasExpoToolchainPatches
        ? BRACES_PATCH_ADVISORIES.map((id) => ({ package: "braces", id }))
        : []),
    ],
    protectedPackageVersions: {
      ...(hasImageSizePatch
        ? { "image-size": IMAGE_SIZE_PATCH_KEY.slice("image-size@".length) }
        : {}),
      ...(hasOpenNextPatch ? { "@opennextjs/aws": OPENNEXT_AWS_WINDOWS_PATCH_VERSION } : {}),
      ...(hasExpoToolchainPatches
        ? {
            braces: BRACES_PATCH_KEY.slice("braces@".length),
          }
        : {}),
      ...(hasElectronToolchainPatches
        ? { "http-cache-semantics": dependencyOverrides["http-cache-semantics"] }
        : {}),
    },
  };
}
