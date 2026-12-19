export function routeSkeletonFrameContent(): string {
  return `import type * as React from "react";

/** Shared frame for route-shaped loading placeholders. */
export function RouteSkeletonFrame({ children, className }: { children: React.ReactNode; className?: string }): React.JSX.Element {
  return <main aria-busy="true" className={"min-w-0 " + (className ?? "")}><div aria-hidden="true">{children}</div></main>;
}
`;
}

export function routeSkeletonsContent(): string {
  return `import type * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RouteSkeletonFrame } from "@/features/system/route-skeleton-frame";

/** Sign-in and sign-up while their form controllers mount. */
export function AuthRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-background px-5 py-12 sm:px-8">
    <div className="w-full max-w-[27.5rem] rounded-lg border bg-card shadow-surface">
      <div className="space-y-2.5 p-6 sm:p-8"><Skeleton className="h-9 w-48 max-w-full" /><Skeleton className="h-4 w-full max-w-sm" /></div>
      <div className="mx-6 ui-rule sm:mx-8" />
      <div className="space-y-5 p-6 sm:p-8">
        {[0, 1].map((index) => <div key={index} className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-10 w-full" /></div>)}
        <Skeleton className="h-10 w-full" />
        <div className="flex flex-wrap justify-between gap-2"><Skeleton className="h-4 w-28" /><Skeleton className="h-4 w-28" /></div>
      </div>
    </div>
  </RouteSkeletonFrame>;
}

/** Recovery and email-verification cards before their request state resolves. */
export function RecoveryRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="flex min-h-[calc(100dvh-4rem)] items-start justify-center bg-background px-5 py-10 sm:px-8 sm:py-14">
    <div className="w-full max-w-[27.5rem] rounded-lg border bg-card shadow-surface">
      <div className="space-y-2.5 p-6 sm:p-8"><Skeleton className="h-9 w-64 max-w-full" /><Skeleton className="h-4 w-full max-w-sm" /></div>
      <div className="mx-6 ui-rule sm:mx-8" />
      <div className="space-y-5 p-6 sm:p-8">
        <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-10 w-full" /></div>
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-4 w-40" />
      </div>
    </div>
  </RouteSkeletonFrame>;
}

/** The two-factor challenge while its form controller mounts. */
export function TwoFactorRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="flex min-h-[calc(100dvh-4rem)] items-start justify-center bg-background px-5 py-10 sm:px-8 sm:py-14">
    <div className="w-full max-w-[27.5rem] rounded-lg border bg-card shadow-surface">
      <div className="space-y-3 p-6 sm:p-8"><Skeleton className="h-5 w-32 rounded-full" /><Skeleton className="h-9 w-56 max-w-full" /><Skeleton className="h-4 w-full max-w-sm" /></div>
      <div className="mx-6 ui-rule sm:mx-8" />
      <div className="space-y-5 p-6 sm:p-8">
        <div className="space-y-2"><Skeleton className="h-4 w-28" /><div className="flex gap-2">{Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-12 w-12" />)}</div></div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-9 w-40" />
      </div>
    </div>
  </RouteSkeletonFrame>;
}

/** The profile summary before the request principal is read. */
export function ProfileRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-5 py-8 sm:px-8 lg:py-10">
    <div className="space-y-2"><Skeleton className="h-9 w-40" /><Skeleton className="h-4 w-full max-w-[60ch]" /></div>
    <section className="rounded-lg border bg-card"><div className="flex items-center gap-4 p-5 sm:p-6"><Skeleton className="size-14 shrink-0 rounded-2xl" /><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-6 w-48 max-w-full" /><Skeleton className="h-4 w-64 max-w-full" /></div></div><div className="space-y-5 border-t p-5 sm:p-6"><div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div><Skeleton className="h-9 w-36" /></div></section>
    <div className="flex flex-wrap gap-2">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-9 w-28" />)}</div>
  </RouteSkeletonFrame>;
}
`;
}

export function workspaceRouteSkeletonsContent(): string {
  return `import type * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RouteSkeletonFrame } from "@/features/system/route-skeleton-frame";

/** Account settings before the profile, security, and session reads settle. */
export function SettingsRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
    <div className="flex min-w-0 flex-col gap-7">
      <div className="space-y-2"><Skeleton className="h-9 w-40" /><Skeleton className="h-4 w-full max-w-[65ch]" /></div>
      <nav className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-3"><Skeleton className="h-9 w-20 rounded-lg" /><Skeleton className="h-9 w-24 rounded-lg" /></nav>
      <section className="grid gap-0 overflow-hidden rounded-lg border bg-card xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="space-y-2 border-b border-border/70 bg-muted/20 p-5 sm:p-6 xl:border-b-0 xl:border-e"><Skeleton className="h-5 w-24" /><Skeleton className="h-4 w-64 max-w-full" /></div>
        <div className="flex flex-col gap-5 p-5 sm:p-6"><Skeleton className="h-10 w-full max-w-xl" /><Skeleton className="h-9 w-32" /></div>
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {[0, 1].map((index) => <section key={index} className="rounded-lg border bg-card"><div className="space-y-2 p-5 sm:p-6"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-full max-w-sm" /></div><div className="space-y-4 border-t p-5 sm:p-6"><Skeleton className="h-10 w-full" /><Skeleton className="h-9 w-36" /></div></section>)}
      </div>
    </div>
  </RouteSkeletonFrame>;
}

/** Billing plans, subscriptions, and history before their query resolves. */
export function BillingRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-4"><div className="space-y-2"><Skeleton className="h-9 w-48" /><Skeleton className="h-4 w-80 max-w-full" /></div><Skeleton className="h-9 w-28" /></div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((index) => <section key={index} className="rounded-lg border bg-card p-5 sm:p-6"><Skeleton className="h-5 w-28" /><Skeleton className="mt-3 h-8 w-24" /><div className="mt-5 space-y-3">{Array.from({ length: 3 }).map((_, row) => <Skeleton key={row} className="h-4 w-full" />)}</div><Skeleton className="mt-6 h-9 w-full" /></section>)}</div>
      <section className="rounded-lg border bg-card"><div className="space-y-2 p-5 sm:p-6"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-full max-w-md" /></div><div className="space-y-3 border-t p-5 sm:p-6">{[0, 1, 2].map((index) => <Skeleton key={index} className="h-14 w-full" />)}</div></section>
    </div>
  </RouteSkeletonFrame>;
}

`;
}

export function adminRouteSkeletonsContent(): string {
  return `import type * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { RouteSkeletonFrame } from "@/features/system/route-skeleton-frame";

/** Admin tables and filters while their request reads settle. */
export function AdminRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-4"><div className="space-y-2"><Skeleton className="h-9 w-44" /><Skeleton className="h-4 w-72 max-w-full" /></div><Skeleton className="h-9 w-32" /></div>
      <div className="flex flex-wrap gap-2"><Skeleton className="h-9 w-56" /><Skeleton className="h-9 w-36" /><Skeleton className="h-9 w-36" /></div>
      <section className="overflow-hidden rounded-lg border bg-card"><div className="space-y-3 p-5 sm:p-6">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border/60 pb-3 last:border-0"><div className="space-y-2"><Skeleton className="h-4 w-40 max-w-full" /><Skeleton className="h-3 w-56 max-w-full" /></div><Skeleton className="h-8 w-24" /></div>)}</div></section>
    </div>
  </RouteSkeletonFrame>;
}

/** The agent conversation shell while the session and transcript load. */
export function AgentRouteSkeleton(): React.JSX.Element {
  return <RouteSkeletonFrame className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
    <div className="flex flex-col gap-7">
      <div className="space-y-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-4 w-full max-w-[65ch]" /></div>
      <section className="max-w-4xl rounded-lg border bg-card"><div className="space-y-2 p-5 sm:p-6"><Skeleton className="h-5 w-36" /><Skeleton className="h-4 w-full max-w-md" /></div><div className="space-y-4 border-t p-5 sm:p-6"><Skeleton className="h-24 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-28" /></div></section>
    </div>
  </RouteSkeletonFrame>;
}
`;
}
