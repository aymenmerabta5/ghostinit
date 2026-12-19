export { buildGenerationPlan } from "./plan-builder.js";
export {
  assertCapabilityOperationEvidence,
  assertClientSurfaceCoverage,
  assertPlanMatchesConfig,
} from "./surface-validation.js";
export { GENERATION_PLAN_ERROR_CODES, GenerationPlanError } from "./plan-validation.js";
export type { GenerationPlanErrorCode } from "./plan-validation.js";
export {
  FILE_LIFECYCLES,
  FILE_OWNERS,
  GENERATION_PLAN_SCHEMA_URI,
  SECRET_DESTINATION_FORMATS,
} from "./types.js";
export type {
  ExternalSecretReference,
  FileLifecycle,
  FileOwner,
  GenerationPlan,
  GenerationPlanInput,
  PlannedFile,
  PlannedFileInput,
  PlannedFileProvenance,
  PlannedFileProvenanceInput,
  PlannedSecretOperation,
  SecretDestination,
  SecretDestinationFormat,
  SelfIssuedSecretOperation,
} from "./types.js";
