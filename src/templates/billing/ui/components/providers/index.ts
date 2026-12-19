// Single implementation lives in ../providers.ts; this barrel only re-exports
// it so the two entry points cannot drift.
export {
  providerPanelContent,
  stripePanelContent,
  chargilyPanelContent,
  paddlePanelContent,
  polarPanelContent,
} from "../providers.js";
