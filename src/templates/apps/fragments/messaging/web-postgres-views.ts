export function messagingWorkspaceViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useSurfaceTranslations } from "@/lib/translations";
import type { useMessagingWorkspace } from "../use-messaging-workspace";

function conversationStamp(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

export function MessagingWorkspaceView({ selected, setSelected, peerEmail, setPeerEmail, conversations, conversationsLoading, conversationsError, conversationsFetching, refreshConversations, starting, startError, startConversation, children }: ReturnType<typeof useMessagingWorkspace> & { children: React.ReactNode }): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <div className="flex min-w-0 flex-col gap-7">
        <header className="flex max-w-[60ch] flex-col gap-2">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
          <p className="text-base leading-7 text-muted-foreground">{t("desktopDescription")}</p>
        </header>
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle as="h2" className="text-base font-semibold tracking-[-0.015em]">{t("conversations")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 p-0">
              <div className="flex flex-col gap-3 px-5 pt-4 sm:px-6">
                {conversationsError ? (
                  <Alert variant="destructive">
                    <AlertTitle>{t("operationError")}</AlertTitle>
                    <AlertDescription>
                      <Button type="button" variant="outline" size="sm" disabled={conversationsFetching} aria-busy={conversationsFetching} onClick={refreshConversations}>{t("refresh")}</Button>
                    </AlertDescription>
                  </Alert>
                ) : null}
                {conversationsLoading ? (
                  <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("loadingConversations")}>
                    {[0, 1, 2, 3].map((index) => (
                      <div key={index} className="flex items-center gap-3 rounded-md border border-border/60 p-3">
                        <Skeleton className="size-8 shrink-0 rounded-full" />
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <Skeleton className="h-3 w-24" />
                          <Skeleton className="h-2.5 w-16" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : conversations.length === 0 ? (
                  conversationsError ? null : (
                    <div className="flex flex-col gap-1.5 px-1 py-5">
                      <p className="text-sm font-medium text-foreground">{t("noConversations")}</p>
                      <p className="text-sm leading-6 text-muted-foreground">{t("noConversationsDescription")}</p>
                    </div>
                  )
                ) : (
                  <div className="flex flex-col gap-1" aria-busy={conversationsFetching}>
                    {conversations.map((conversation) => {
                      const active = selected === conversation.id;
                      const stamp = conversationStamp(conversation.updatedAt);
                      return (
                        <Button key={conversation.id} type="button" variant={active ? "secondary" : "ghost"} onClick={() => setSelected(conversation.id)} aria-pressed={active} className="relative h-auto min-h-14 w-full px-3 py-2 text-start">
                          <span className="flex w-full min-w-0 items-center gap-3">
                            <span aria-hidden dir="ltr" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/60 font-mono text-[0.625rem] uppercase text-muted-foreground">{conversation.id.slice(0, 2)}</span>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="truncate text-sm font-medium leading-5 text-foreground">{t("conversation")}</span>
                              <code dir="ltr" title={conversation.id} className="truncate font-mono text-[0.6875rem] leading-4 text-muted-foreground">{conversation.id.slice(0, 8)}</code>
                            </span>
                            {stamp ? <time dateTime={stamp} className="shrink-0 font-mono text-[0.625rem] tabular-nums text-muted-foreground">{stamp}</time> : null}
                          </span>
                          {active ? <span aria-hidden className="ui-spectral absolute inset-y-2 start-0 w-0.5 rounded-full" /> : null}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="ui-rule mx-5 sm:mx-6" aria-hidden />
              <div className="flex flex-col gap-3 px-5 pb-5 sm:px-6 sm:pb-6">
                <Field>
                  <FieldLabel htmlFor="message-recipient">{t("peerEmail")}</FieldLabel>
                  <Input id="message-recipient" type="email" autoComplete="email" value={peerEmail} aria-describedby="message-recipient-help" onChange={(event) => setPeerEmail(event.target.value)} placeholder={t("peerEmail")} />
                  <FieldDescription id="message-recipient-help">{t("peerEmailHelp")}</FieldDescription>
                </Field>
                <Button variant="outline" disabled={starting || !peerEmail.trim()} aria-busy={starting} onClick={startConversation}>{starting ? t("starting") : t("startDirectMessage")}</Button>
                {startError ? <Alert variant="destructive"><AlertDescription>{t("operationError")}</AlertDescription></Alert> : null}
              </div>
            </CardContent>
          </Card>
          <div className="min-w-0">
            {children ?? (
              <Empty className="ui-frame min-h-[20rem]">
                <EmptyHeader>
                  <EmptyTitle>{t("selectOrStart")}</EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
`;
}

export function messageComposerViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSurfaceTranslations } from "@/lib/translations";
import type { useMessageComposer } from "../use-message-composer";

export function MessageComposerView({ body, hasFile, pending, error, changeBody, changeFile, submit }: ReturnType<typeof useMessageComposer>): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  return (
    <div className="flex flex-col gap-3 border-t border-border/70 px-3 pb-3 pt-3 sm:px-4 sm:pb-4">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{t("sendError")}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2">
        <label htmlFor="message-body" className="sr-only">{t("messagePlaceholder")}</label>
        <Input id="message-body" value={body} onChange={(event) => changeBody(event.target.value)} placeholder={t("messagePlaceholder")} enterKeyHint="send" onKeyDown={(event) => { if (event.key === "Enter" && !hasFile) submit(); }} />
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="message-file" className="text-[0.8125rem] leading-5 text-muted-foreground">{t("attach")}</label>
          <Input id="message-file" type="file" onChange={(event) => changeFile(event.target.files?.[0] ?? null)} className="max-w-[15rem] text-xs file:me-2 file:rounded-md file:border file:border-border file:bg-muted file:px-2 file:py-1 file:text-xs file:font-medium" />
          <Button className="ms-auto" onClick={submit} disabled={pending || (!body.trim() && !hasFile)} aria-busy={pending}>{pending ? t("sending") : t("send")}</Button>
        </div>
      </div>
    </div>
  );
}
`;
}

export function messageThreadViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import { MessageList } from "./message-list";
import type { useMessageThread } from "../use-message-thread";

export function MessageThreadView({ conversationId, messages, loading, typing, error, refreshing, refresh, children }: ReturnType<typeof useMessageThread> & { children: React.ReactNode }): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  return (
    <Card className="flex min-h-[32rem] min-w-0 flex-col overflow-hidden">
      <CardHeader className="border-b border-border/70 pb-4">
        <CardTitle as="h2" className="text-base font-semibold tracking-[-0.015em]">{t("thread", { id: conversationId.slice(0, 8) })}</CardTitle>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("participantOnly")}</p>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 p-0">
        {error ? (
          <Alert variant="destructive" className="mx-4 mt-4 sm:mx-5">
            <AlertTitle>{t("operationError")}</AlertTitle>
            <AlertDescription>
              <Button type="button" variant="outline" size="sm" disabled={refreshing} aria-busy={refreshing} onClick={refresh}>{t("refresh")}</Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {!error || (messages?.length ?? 0) > 0 ? <MessageList messages={messages} isLoading={loading} isTyping={typing} /> : null}
        {children}
      </CardContent>
    </Card>
  );
}
`;
}
