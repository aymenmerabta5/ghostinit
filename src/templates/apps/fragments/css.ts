// Package, single, web, and native outputs share this semantic token renderer.

export const tailwindImports = `@import "tailwindcss";
@import "@fontsource-variable/geist/wght.css";
@import "@fontsource-variable/geist-mono/wght.css";
@import "@fontsource-variable/noto-sans-arabic/wght.css";
@import "@fontsource-variable/bricolage-grotesque/wght.css";
@custom-variant dark (&:is(.dark *));
@custom-variant light (&:is(.light *));`;

export const oklchDarkTokens = `.dark {
  --background: oklch(0.1850 0.0140 262);
  --foreground: oklch(0.9600 0.0050 258);
  --card: oklch(0.2220 0.0160 262);
  --card-foreground: oklch(0.9600 0.0050 258);
  --popover: oklch(0.2520 0.0180 262);
  --popover-foreground: oklch(0.9600 0.0050 258);
  --primary: oklch(0.7600 0.1300 264);
  --primary-foreground: oklch(0.1850 0.0200 262);
  --secondary: oklch(0.2620 0.0180 262);
  --secondary-foreground: oklch(0.9600 0.0050 258);
  --muted: oklch(0.2620 0.0180 262);
  --muted-foreground: oklch(0.7350 0.0150 260);
  --accent: oklch(0.3050 0.0450 264);
  --accent-foreground: oklch(0.9200 0.0350 264);
  --destructive: oklch(0.7200 0.1500 25);
  --destructive-foreground: oklch(0.1850 0.0200 262);
  --border: oklch(0.3500 0.0200 262);
  --input: oklch(0.5300 0.0250 262);
  --ring: oklch(0.7600 0.1300 264);
  --success: oklch(0.8000 0.1100 155);
  --warning: oklch(0.8300 0.1100 75);
  --code: oklch(0.2050 0.0160 262);
  --code-foreground: oklch(0.8200 0.0350 262);
  --chart-1: oklch(0.7600 0.1300 264);
  --chart-2: oklch(0.7800 0.1200 62);
  --chart-3: oklch(0.7200 0.1000 190);
  --chart-4: oklch(0.7600 0.1100 310);
  --chart-5: oklch(0.6800 0.0300 260);
  --sidebar: oklch(0.2050 0.0150 262);
  --sidebar-foreground: oklch(0.9600 0.0050 258);
  --sidebar-primary: oklch(0.7600 0.1300 264);
  --sidebar-primary-foreground: oklch(0.1850 0.0200 262);
  --sidebar-accent: oklch(0.3050 0.0450 264);
  --sidebar-accent-foreground: oklch(0.9200 0.0350 264);
  --sidebar-border: oklch(0.3500 0.0200 262);
  --sidebar-ring: oklch(0.7600 0.1300 264);
  --scrim: oklch(0.1200 0.0160 262 / 0.72);
  --elevation-control: 0 1px 2px oklch(0.0800 0.0100 262 / 0.40);
  --elevation-surface: 0 1px 2px oklch(0.0800 0.0100 262 / 0.30), 0 10px 30px -18px oklch(0.0800 0.0100 262 / 0.60);
  --elevation-popover: 0 18px 44px -16px oklch(0.0800 0.0100 262 / 0.70);
  --elevation-modal: 0 36px 88px -24px oklch(0.0800 0.0100 262 / 0.80);
}`;

export const oklchLightTokens = `:root,
.light {
  --background: oklch(0.9740 0.0040 258);
  --foreground: oklch(0.2450 0.0200 262);
  --card: oklch(0.9970 0.0015 258);
  --card-foreground: oklch(0.2450 0.0200 262);
  --popover: oklch(0.9970 0.0015 258);
  --popover-foreground: oklch(0.2450 0.0200 262);
  --primary: oklch(0.4800 0.1750 264);
  --primary-foreground: oklch(0.9880 0.0020 258);
  --secondary: oklch(0.9440 0.0080 258);
  --secondary-foreground: oklch(0.2450 0.0200 262);
  --muted: oklch(0.9440 0.0080 258);
  --muted-foreground: oklch(0.4950 0.0180 260);
  --accent: oklch(0.9350 0.0250 264);
  --accent-foreground: oklch(0.3600 0.1200 264);
  --destructive: oklch(0.5250 0.1900 25);
  --destructive-foreground: oklch(0.9880 0.0020 258);
  --border: oklch(0.9080 0.0080 258);
  --input: oklch(0.6200 0.0180 258);
  --ring: oklch(0.4800 0.1750 264);
  --success: oklch(0.5000 0.1100 155);
  --warning: oklch(0.5600 0.1300 70);
  --code: oklch(0.9600 0.0060 258);
  --code-foreground: oklch(0.3600 0.0400 264);
  --chart-1: oklch(0.4800 0.1750 264);
  --chart-2: oklch(0.6200 0.1500 42);
  --chart-3: oklch(0.5200 0.1200 190);
  --chart-4: oklch(0.5600 0.1300 300);
  --chart-5: oklch(0.4200 0.0400 262);
  --sidebar: oklch(0.9880 0.0030 258);
  --sidebar-foreground: oklch(0.2450 0.0200 262);
  --sidebar-primary: oklch(0.4800 0.1750 264);
  --sidebar-primary-foreground: oklch(0.9880 0.0020 258);
  --sidebar-accent: oklch(0.9350 0.0250 264);
  --sidebar-accent-foreground: oklch(0.3600 0.1200 264);
  --sidebar-border: oklch(0.9080 0.0080 258);
  --sidebar-ring: oklch(0.4800 0.1750 264);
  --scrim: oklch(0.1600 0.0200 262 / 0.48);
  --elevation-control: 0 1px 2px oklch(0.2000 0.0200 262 / 0.07);
  --elevation-surface: 0 1px 2px oklch(0.2000 0.0200 262 / 0.04), 0 10px 26px -18px oklch(0.2000 0.0200 262 / 0.14);
  --elevation-popover: 0 18px 44px -16px oklch(0.2000 0.0200 262 / 0.20);
  --elevation-modal: 0 36px 88px -24px oklch(0.2000 0.0200 262 / 0.30);
  --radius: 0.75rem;
  --duration-fast: 150ms;
  --duration-standard: 200ms;
  --duration-entry: 640ms;
  --ease-standard: cubic-bezier(0.25, 1, 0.5, 1);
  --ease-entry: cubic-bezier(0.16, 1, 0.3, 1);
  --layer-navigation: 20;
  --layer-overlay: 40;
  --layer-modal: 50;
  --layer-popover: 60;
  --layer-tooltip: 70;
  --layer-toast: 80;
}`;

const colorTokenNames = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "destructive-foreground",
  "border",
  "input",
  "ring",
  "success",
  "warning",
  "code",
  "code-foreground",
  "scrim",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
] as const;

function renderColorMappings(indent: string): string {
  return colorTokenNames.map((name) => `${indent}--color-${name}: var(--${name});`).join("\n");
}

export const themeInlineTokens = `@theme inline {
${renderColorMappings("  ")}
  --radius-sm: calc(var(--radius) - 6px);
  --radius-md: calc(var(--radius) - 4px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --shadow-control: var(--elevation-control);
  --shadow-surface: var(--elevation-surface);
  --shadow-popover: var(--elevation-popover);
  --shadow-modal: var(--elevation-modal);
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  --tracking-display: -0.03em;
  --animate-rise: ui-rise var(--duration-entry) var(--ease-entry) both;
}`;

const uniwindVariantLayer = `@layer theme {
  :root {
    @variant light {
${renderColorMappings("      ")}
    }
    @variant dark {
${renderColorMappings("      ")}
    }
  }
}`;

export const baseLayer = `@theme inline {
  --font-sans: var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  --font-mono: var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  --font-display: var(--font-bricolage), "Noto Sans Arabic Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
}

@layer base {
  :root {
    --font-geist-sans: "Geist Variable", "Noto Sans Arabic Variable";
    --font-geist-mono: "Geist Mono Variable";
    --font-bricolage: "Bricolage Grotesque Variable";
  }
  * {
    @apply border-border outline-ring/50;
  }
  html {
    -webkit-tap-highlight-color: transparent;
    scroll-behavior: smooth;
  }
  body {
    @apply bg-background text-foreground antialiased;
    font-family: var(--font-sans);
    font-size: 0.9375rem;
    line-height: 1.6;
    text-rendering: optimizeLegibility;
    font-feature-settings: "cv02", "cv03", "cv04", "ss01";
  }
  h1, h2, h3, .display {
    font-family: var(--font-display);
    font-weight: 600;
    letter-spacing: var(--tracking-display);
    text-wrap: balance;
  }
  h4, h5, h6 {
    letter-spacing: -0.015em;
  }
  h1 {
    letter-spacing: -0.035em;
  }
  p, li, dd {
    text-wrap: pretty;
  }
  ::selection {
    background-color: var(--primary);
    color: var(--primary-foreground);
  }
  code, pre, kbd, samp {
    font-family: var(--font-mono);
    font-feature-settings: "liga" 0;
  }
}

@layer components {
  /* Measured field for the landing and auth panels. Hairlines come from the
     border token so the grid follows both themes without a second color. */
  .ui-grid-field {
    background-image:
      linear-gradient(to right, color-mix(in oklch, var(--border) 80%, transparent) 1px, transparent 1px),
      linear-gradient(to bottom, color-mix(in oklch, var(--border) 80%, transparent) 1px, transparent 1px);
    background-size: 40px 40px;
    background-position: center;
  }

  .ui-grid-field-fade {
    -webkit-mask-image: radial-gradient(ellipse 78% 70% at 50% 32%, black 18%, transparent 78%);
    mask-image: radial-gradient(ellipse 78% 70% at 50% 32%, black 18%, transparent 78%);
  }

  /* One orchestrated entrance per surface. Children opt in with ui-reveal-item
     and may set --ui-delay for stagger; reduced motion removes both. */
  .ui-reveal-item {
    animation: ui-rise var(--duration-entry) var(--ease-entry) both;
    animation-delay: var(--ui-delay, 0ms);
  }

  .ui-rise {
    animation: ui-rise var(--duration-entry) var(--ease-entry) both;
  }
}

@keyframes ui-rise {
  from {
    opacity: 0;
    transform: translate3d(0, 14px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  .ui-reveal-item,
  .ui-rise {
    animation: none;
    opacity: 1;
    transform: none;
  }
}`;

export function semanticThemeCssContent(): string {
  return `${oklchLightTokens}

${oklchDarkTokens}

${themeInlineTokens}

${uniwindVariantLayer}
`;
}

function harnessSourceLines(nodeModules: string | undefined): string {
  if (!nodeModules) return "";
  return `@source "${nodeModules}/streamdown/dist/*.js";
@source "${nodeModules}/@streamdown/code/dist/*.js";
`;
}

export function standaloneWebGlobalCssContent(nodeModules?: string): string {
  return `${tailwindImports}
${harnessSourceLines(nodeModules)}
${semanticThemeCssContent()}
${baseLayer}
`;
}

export function globalCssContent(nodeModules?: string): string {
  return `@import "tailwindcss";
@import "@fontsource-variable/geist/wght.css";
@import "@fontsource-variable/geist-mono/wght.css";
@import "@fontsource-variable/noto-sans-arabic/wght.css";
@import "@fontsource-variable/bricolage-grotesque/wght.css";
@import "@repo/ui/theme.css";
@import "tw-animate-css";
@custom-variant dark (&:is(.dark *));
@custom-variant light (&:is(.light *));
${harnessSourceLines(nodeModules)}
${baseLayer}
`;
}

/** Native CSS consumes the portable contract without the DOM base layer. */
export function mobileGlobalCssContent(): string {
  return `@import "tailwindcss";
@import "uniwind";
@import "@repo/ui/theme.css";
@import "tw-animate-css";

@source "./app/**/*.{js,jsx,ts,tsx}";
@source "./src/**/*.{js,jsx,ts,tsx}";
@source "./components/**/*.{js,jsx,ts,tsx}";

@custom-variant dark (&:is(.dark *));
@custom-variant light (&:is(.light *));
`;
}
