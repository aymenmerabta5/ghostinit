# Spectral Ink: GhostInit UI redesign brief

Status: working brief for the 2026-12 UI/UX overhaul. Supersedes the visual
direction of the 2026-09-07 records; the palette itself is owner-owned and
unchanged.

## What we are designing

The UI that GhostInit _generates_: marketing, auth, dashboard, settings, admin,
billing, messaging, identity workspace, capability surfaces, Expo app, Electron
app, PDF and email documents, and the CLI's interactive flow. A generated
project should look like a finished product with a point of view, not a demo
scaffold.

## Direction

**Spectral Ink.** A drafting table under prism light: porcelain paper, ink
type, fine construction lines, and one chromatic gesture taken from the chart
spectrum. Precision without coldness. Motion reveals structure instead of
decorating it.

The existing OKLCH palette is final. Do not change color token values, theme
structure, or `src/templates/apps/fragments/css.ts` (owner-owned). Identity
comes from typography, composition, hairlines, the signature classes below,
and motion.

## Visual grammar

### Type

Display is Bricolage Grotesque; UI text is Geist; data and code are Geist Mono.
Use these exact recipes so every surface shares one scale.

- Marketing display: `font-display text-[clamp(2.75rem,6vw,4.75rem)] font-semibold leading-[0.98] tracking-[-0.045em]`
- Page title: `text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]`
- Section title: `text-lg font-semibold leading-snug tracking-[-0.02em]`
- Card title: `text-base font-semibold tracking-[-0.015em]`
- Lead: `text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8`
- Meta: `text-[0.8125rem] leading-5 text-muted-foreground`
- Data label (only when it labels real data): `font-mono text-[0.6875rem] leading-4 tracking-[0.02em] text-muted-foreground`
- Aligned numbers: add `tabular-nums`.

Prose stays at or below 65 characters. UI descriptions stay at or below 60ch.
Do not add a typographic eyebrow above a heading unless it states real
metadata.

### Layout

- Container: `mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10`.
- Section rhythm: `gap-10 sm:gap-14`; page vertical padding `py-8 lg:py-10`.
- Card padding: `p-6 sm:p-8`. Lists use dividers, not a card per row.
- Prefer asymmetric splits, e.g. `lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`.
- One dominant element per view. One primary action per region.
- Left-align by default (logical start). Center only auth, recovery and empty
  states.
- Never nest cards. A card may contain wells, rows, or code blocks.

### Shape and elevation

Controls `rounded-md`, cards and menus `rounded-lg`, dialogs `rounded-xl`,
badges and chips `rounded-full`. Borders are hairlines. `shadow-surface` is for
real surfaces, `shadow-popover` for floating menus, `shadow-modal` for dialogs.
Avatars stay circular.

### Signature classes (web only, defined in web-base.css)

Use each at most once per view, and only where it means something.

- `ui-spectral`: the prism rule. Active navigation marker, a single hero edge.
- `ui-rule`: a hairline that fades at both ends. Section separators.
- `ui-frame`: corner ticks on one framed panel per page.
- `ui-halo`: ambient spectral bloom behind the hero or a teaching empty state.
- `ui-stagger`: one orchestrated entrance for a list of at most six children.
- `ui-shimmer`: skeleton loading.
- `ui-press`, `ui-lift`: tactile feedback on interactive elements.

### Motion

- Entrance: `ui-reveal-item` / `ui-stagger`, 640ms, one per surface.
- State change: 150-200ms; animate what changed (disclosure, pending, tab).
- No loops except the slow `ui-halo` drift. No parallax, no scroll-jacking.
- Respect `prefers-reduced-motion`; never ship motion without the guard.

### Color use

Primary is for actions, links and active state. Destructive only for
destruction. Success and warning only for real state. Charts for data. Tint
surfaces at `/5` to `/10`; never use decoration to encode meaning. Both themes
must stay complete and legible.

## Copy

Sentence case, active voice, second person. Name things the way a user would.
No exclamation marks, no "seamless/supercharge/effortless/unlock". Errors say
what happened and what to do next. Empty states say what this is and offer one
action. Every label does one job.

## Accessibility and RTL

- Visible `focus-visible` ring, 2px, offset 2.
- AA contrast in both themes. State is never color alone.
- Logical CSS properties (`ms/me/ps/pe/start/end`); mirror directional icons
  with `rtl:rotate-180`.
- 40px minimum web controls, 44px native touch targets, ordered headings,
  landmarks, accessible names.
- Long translated strings wrap; actions never leave the viewport.

## Generated-code architecture

This is a visual/UX pass, not a feature rewrite. Preserve capabilities,
exports, import paths, routes, authorization and data behavior.

- Routes stay thin; feature-root TSX composes; `queries.ts`/`mutations.ts` own
  remote state; `use-*.ts` owns workflows; views take typed props.
- Do not add `@repo/*` aliases in single mode; never import DOM presenters into
  Expo or renderer code into the Electron main process.
- Keep server authorization regardless of what a view renders.

## Avoid

Cream + serif + terracotta; near-black + acid green; broadsheet columns; the
uniform SaaS card kit; all-caps eyebrows; middle-dot meta strings; monospace
labels on everything; a `→` appended to every link; tinted near-black standing
in for black; gradient washes used as decoration.

## Verification

- `bun run typecheck`
- `bun test tests/unit/generation-matrix.test.ts --timeout 100000` (parses every
  emitted TS/TSX)
- targeted unit tests for your surface, when they exist
- `bunx oxlint <owned files>` and `bunx oxfmt --check <owned files>`

Report the exact files changed and which gates passed. Never report a gate you
did not run.
