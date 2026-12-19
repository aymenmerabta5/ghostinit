export { billingEnvLines, billingEnvLocalLines, billingEnvLocalLinesFiltered } from "./billing.js";
export {
  audienceCapabilities,
  coreEnvExampleLines,
  coreEnvLocalLines,
  resendExampleLines,
  resendLocalLines,
} from "./core.js";
export {
  envExampleContent,
  envPlaceholderContent,
  envLocalContent,
  filteredEnvExample,
  filteredEnvLocal,
  filteredEnvLocalPublic,
  stripClientAnalyticsEnv,
} from "./builders.js";
import { ENV_PLACEHOLDERS } from "../../../lib/constants.js";
// Compatibility copy kept for existing imports; its values must match the
// manifest so no caller sees a shorter BETTER_AUTH_SECRET placeholder.
export const Placeholders: Record<string, string> = {
  BETTER_AUTH_SECRET: ENV_PLACEHOLDERS.BETTER_AUTH_SECRET,
};
export { ENV_PLACEHOLDERS };
export const PlaceholdersCompat = ENV_PLACEHOLDERS;
