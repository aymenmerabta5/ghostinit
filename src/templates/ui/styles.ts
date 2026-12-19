import { baseLayer, semanticThemeCssContent } from "../apps/fragments/css.js";
import { file, type TemplateFile } from "../shared.js";
import type { ResolvedUiLayout, UiAdapterId } from "./layout.js";

const webAdapters = new Set<UiAdapterId>(["next", "tanstack", "electron"]);

export type DesignStyleKind =
  | "tokens"
  | "utilities"
  | "semantic-states"
  | "web-base"
  | "native-base"
  | "composition"
  | "adapter";

export interface DesignStyleSource {
  readonly id: string;
  readonly kind: DesignStyleKind;
  readonly path: string;
  readonly importPath: string;
  readonly content: string;
  readonly adapter: UiAdapterId | null;
}

export function utilitiesCssContent(): string {
  return `@utility ui-surface {
  background-color: var(--background);
  color: var(--foreground);
}

@utility ui-surface-card {
  background-color: var(--card);
  border-color: var(--border);
  border-radius: var(--radius);
  border-width: 1px;
  color: var(--card-foreground);
}

@utility ui-text-muted {
  color: var(--muted-foreground);
}

@utility ui-focus-ring {
  outline-color: var(--ring);
  outline-offset: 2px;
  outline-style: solid;
  outline-width: 2px;
}

@utility ui-press {
  transition: transform var(--duration-fast) var(--ease-standard);
  &:active {
    transform: scale(0.98);
  }
}

@utility ui-lift {
  transition:
    transform var(--duration-standard) var(--ease-standard),
    box-shadow var(--duration-standard) var(--ease-standard),
    border-color var(--duration-standard) var(--ease-standard);
  @media (hover: hover) {
    &:hover {
      transform: translateY(-2px);
      box-shadow: var(--elevation-popover);
    }
  }
  &:active {
    transform: translateY(0);
  }
}
`;
}

/** Semantic interaction vocabulary only. DOM resets belong to web-base.css. */
export function baseContractCssContent(): string {
  return `@custom-variant ui-hover (&:where(.ui-hover, .ui-hover *));
@custom-variant ui-active (&:where(.ui-active, .ui-active *));
@custom-variant ui-selected (&:where(.ui-selected, .ui-selected *));
@custom-variant ui-disabled (&:where(.ui-disabled, .ui-disabled *));
@custom-variant ui-loading (&:where(.ui-loading, .ui-loading *));
@custom-variant ui-error (&:where(.ui-error, .ui-error *));

@theme inline {
  --ui-role-canvas: var(--background);
  --ui-role-content: var(--foreground);
  --ui-role-surface: var(--card);
  --ui-role-surface-content: var(--card-foreground);
  --ui-role-muted-content: var(--muted-foreground);
  --ui-role-action: var(--primary);
  --ui-role-action-content: var(--primary-foreground);
  --ui-role-danger: var(--destructive);
  --ui-role-focus: var(--ring);
}
`;
}

/**
 * Web-only signature layer. Native compositions never import this file, so
 * pseudo-elements and background images stay off the React Native path.
 */
export function webSignatureCssContent(): string {
  return `@layer components {
  /* A hairline that fades at both ends so it reads the same in LTR and RTL. */
  .ui-rule {
    block-size: 1px;
    background-image: linear-gradient(to right, transparent, var(--border) 14%, var(--border) 86%, transparent);
  }

  /* The one chromatic gesture: a prism edge drawn from the chart spectrum. */
  .ui-spectral {
    background-image: linear-gradient(100deg, var(--chart-1), var(--chart-3) 52%, var(--chart-4));
  }

  /* Technical-drawing corner ticks. Two logical corners, no image assets. */
  .ui-frame {
    position: relative;
  }
  .ui-frame::before,
  .ui-frame::after {
    content: "";
    position: absolute;
    inline-size: 10px;
    block-size: 10px;
    pointer-events: none;
    border-color: color-mix(in oklch, var(--primary) 55%, transparent);
  }
  .ui-frame::before {
    inset-block-start: -1px;
    inset-inline-start: -1px;
    border-block-start: 1px solid;
    border-inline-start: 1px solid;
  }
  .ui-frame::after {
    inset-block-end: -1px;
    inset-inline-end: -1px;
    border-block-end: 1px solid;
    border-inline-end: 1px solid;
  }

  /* Ambient spectral bloom behind hero fields and teaching empty states. */
  .ui-halo {
    position: relative;
    isolation: isolate;
  }
  .ui-halo::before {
    content: "";
    position: absolute;
    inset: -20%;
    z-index: -1;
    pointer-events: none;
    background:
      radial-gradient(38% 44% at 32% 38%, color-mix(in oklch, var(--chart-1) 18%, transparent), transparent 72%),
      radial-gradient(34% 40% at 66% 42%, color-mix(in oklch, var(--chart-3) 14%, transparent), transparent 74%),
      radial-gradient(30% 36% at 52% 68%, color-mix(in oklch, var(--chart-4) 12%, transparent), transparent 76%);
    animation: ui-spectral-drift 26s var(--ease-standard) infinite alternate;
  }

  /* Shimmer keeps a loading region legible without a second color. */
  .ui-shimmer {
    position: relative;
    overflow: hidden;
  }
  .ui-shimmer::after {
    content: "";
    position: absolute;
    inset: 0;
    transform: translateX(-100%);
    background-image: linear-gradient(90deg, transparent, color-mix(in oklch, var(--card) 70%, transparent), transparent);
    animation: ui-shimmer 1.6s var(--ease-standard) infinite;
  }

  /* One orchestrated entrance per surface, in reading order. */
  .ui-stagger > * {
    animation: ui-rise var(--duration-entry) var(--ease-entry) both;
  }
  .ui-stagger > *:nth-child(2) { animation-delay: 60ms; }
  .ui-stagger > *:nth-child(3) { animation-delay: 120ms; }
  .ui-stagger > *:nth-child(4) { animation-delay: 180ms; }
  .ui-stagger > *:nth-child(5) { animation-delay: 240ms; }
  .ui-stagger > *:nth-child(6) { animation-delay: 300ms; }
}

@keyframes ui-spectral-drift {
  from { transform: translate3d(-2%, -1%, 0) scale(1); opacity: 0.75; }
  to { transform: translate3d(3%, 2%, 0) scale(1.1); opacity: 1; }
}

@keyframes ui-shimmer {
  to { transform: translateX(100%); }
}

@media (prefers-reduced-motion: reduce) {
  .ui-halo::before,
  .ui-shimmer::after,
  .ui-stagger > * {
    animation: none;
  }
}
`;
}

export function webBaseCssContent(): string {
  return `${baseLayer}\n${webSignatureCssContent()}`;
}

export function nativeBaseTsContent(): string {
  return `export const nativeBaseRoles = {
  canvas: "flex-1 bg-background",
  content: "text-base text-foreground",
  surface: "rounded-lg border border-border bg-card text-card-foreground",
  mutedContent: "text-muted-foreground",
  action: "bg-primary text-primary-foreground",
  danger: "bg-destructive text-destructive-foreground",
  focus: "border-ring",
} as const;

export const nativeInteractionStates = {
  active: "ui-active",
  disabled: "ui-disabled",
  error: "ui-error",
  hover: "ui-hover",
  loading: "ui-loading",
  selected: "ui-selected",
} as const;

export type NativeBaseRole = keyof typeof nativeBaseRoles;
export type NativeInteractionState = keyof typeof nativeInteractionStates;
`;
}

export function webCompositionCssContent(): string {
  return `@import "tailwindcss";
@import "@fontsource-variable/geist/wght.css";
@import "@fontsource-variable/geist-mono/wght.css";
@import "@fontsource-variable/noto-sans-arabic/wght.css";
@import "@fontsource-variable/bricolage-grotesque/wght.css";
@import "tw-animate-css";
@import "./theme.css";
@import "./utilities.css";
@import "./base.contract.css";
@import "./web-base.css";

@custom-variant dark (&:is(.dark *));
@custom-variant light (&:is(.light *));
`;
}

export function nativeCompositionCssContent(): string {
  return `@import "tailwindcss";
@import "./theme.css";
@import "./utilities.css";
@import "./base.contract.css";

@custom-variant dark (&:is(.dark *));
@custom-variant light (&:is(.light *));
`;
}

export function adapterCssContent(adapter: UiAdapterId): string {
  const composition = webAdapters.has(adapter) ? "web.css" : "native.css";
  return `/* GhostInit design adapter ${adapter}/v1. Platform rules stay in ${composition}. */
@import "../../${composition}";
`;
}

/**
 * Portable entrypoint behind `stylesImport`. It deliberately excludes DOM
 * resets and native composition so any selected adapter can import the base.
 */
export function portableStylesIndexCssContent(): string {
  return `@import "./theme.css";
@import "./utilities.css";
@import "./base.contract.css";
`;
}

export function compatibilityThemeCssContent(): string {
  return `/* Compatibility entrypoint. The OKLCH --background tokens and @theme inline mapping live in styles/theme.css. */
@import "./styles/theme.css";
`;
}

export function designStyleSources(
  layout: ResolvedUiLayout,
  adapters: readonly UiAdapterId[],
): readonly DesignStyleSource[] {
  const selected = new Set(adapters);
  const hasWeb = adapters.some((adapter) => webAdapters.has(adapter));
  const hasNative = selected.has("expo");
  const sources: DesignStyleSource[] = [
    {
      id: "composition.portable",
      kind: "composition",
      path: `${layout.stylesRoot}/index.css`,
      importPath: layout.stylesImport,
      content: portableStylesIndexCssContent(),
      adapter: null,
    },
    {
      id: "tokens.theme",
      kind: "tokens",
      path: `${layout.stylesRoot}/theme.css`,
      importPath: `${layout.stylesImport}/theme.css`,
      content: semanticThemeCssContent(),
      adapter: null,
    },
    {
      id: "utilities.portable",
      kind: "utilities",
      path: `${layout.stylesRoot}/utilities.css`,
      importPath: `${layout.stylesImport}/utilities.css`,
      content: utilitiesCssContent(),
      adapter: null,
    },
    {
      id: "states.base-contract",
      kind: "semantic-states",
      path: `${layout.stylesRoot}/base.contract.css`,
      importPath: `${layout.stylesImport}/base.contract.css`,
      content: baseContractCssContent(),
      adapter: null,
    },
  ];

  if (hasWeb) {
    sources.push(
      {
        id: "base.web",
        kind: "web-base",
        path: `${layout.stylesRoot}/web-base.css`,
        importPath: `${layout.stylesImport}/web-base.css`,
        content: webBaseCssContent(),
        adapter: null,
      },
      {
        id: "composition.web",
        kind: "composition",
        path: `${layout.stylesRoot}/web.css`,
        importPath: `${layout.stylesImport}/web.css`,
        content: webCompositionCssContent(),
        adapter: null,
      },
    );
  }

  if (hasNative) {
    sources.push(
      {
        id: "base.native",
        kind: "native-base",
        path: `${layout.stylesRoot}/native-base.ts`,
        importPath: `${layout.stylesImport}/native-base`,
        content: nativeBaseTsContent(),
        adapter: null,
      },
      {
        id: "composition.native",
        kind: "composition",
        path: `${layout.stylesRoot}/native.css`,
        importPath: `${layout.stylesImport}/native.css`,
        content: nativeCompositionCssContent(),
        adapter: null,
      },
    );
  }

  for (const adapter of adapters) {
    sources.push({
      id: `adapter.${adapter}.v1`,
      kind: "adapter",
      path: `${layout.stylesRoot}/adapters/${adapter}/v1.css`,
      importPath: `${layout.stylesImport}/adapters/${adapter}/v1.css`,
      content: adapterCssContent(adapter),
      adapter,
    });
  }

  return sources.sort((left, right) => left.path.localeCompare(right.path));
}

export function designStyleFiles(
  layout: ResolvedUiLayout,
  adapters: readonly UiAdapterId[],
): TemplateFile[] {
  return designStyleSources(layout, adapters).map((source) => file(source.path, source.content));
}
