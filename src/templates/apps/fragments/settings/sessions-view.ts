export function sessionsViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSurfaceTranslations } from "@/lib/translations";
import { SessionList } from "./session-list";
import type { IdentitySessions } from "../use-identity-sessions";
export function SessionsView({ state }: { state: IdentitySessions }): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const common = useSurfaceTranslations("common");
  const hasSessions = state.sessions.length > 0;
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("sessions.title")}</h2>
          {state.readSucceeded || hasSessions ? <Badge variant="secondary">{state.sessions.length}</Badge> : null}
        </div>
        <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("sessions.description")}</p>
      </header>
      {state.error ? <Alert variant="destructive">
        <AlertTitle>{t("sessions.errorTitle")}</AlertTitle>
        <AlertDescription>{state.error instanceof Error ? state.error.message : t("sessions.genericError")}</AlertDescription>
        <Button type="button" variant="outline" disabled={state.isRefreshing} onClick={state.refresh}>{common("retry")}</Button>
      </Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={state.refresh} disabled={state.isRefreshing}>{state.isRefreshing ? t("sessions.loading") : t("sessions.refresh")}</Button>
        <Button variant="destructive" onClick={state.revokeOtherSessions} disabled={state.sessions.length <= 1 || state.isRevokingOthers}>{state.isRevokingOthers ? t("sessions.revokingOthers") : t("sessions.revokeOthers")}</Button>
      </div>
      {state.isLoading || hasSessions ? <SessionList
        currentSessionId={state.currentSessionId}
        isLoading={state.isLoading}
        pendingSessionId={state.pendingSessionId}
        sessions={state.sessions}
        onRevoke={state.revokeSession}
      /> : state.readSucceeded ? <div className="flex flex-col gap-1.5 border-t border-border/60 pt-4">
        <p className="text-base font-semibold">{t("sessions.empty")}</p>
      </div> : null}
    </section>
  );
}
`;
}
