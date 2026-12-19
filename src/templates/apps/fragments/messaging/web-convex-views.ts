export function convexSidebarViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSurfaceTranslations } from "@/lib/translations";
import type { ConversationId, ConversationItem } from "../model";

function conversationStamp(value: number | undefined): string | null {
  if (value === undefined) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

export function ConvexConversationSidebar({ conversations, selected, onSelect, children }: { conversations: ConversationItem[]; selected: ConversationId | null; onSelect(id: ConversationId): void; children: React.ReactNode }): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/70 pb-4">
        <CardTitle as="h2" className="text-base font-semibold tracking-[-0.015em]">{t("conversations")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 p-0">
        <div className="flex flex-col gap-1 px-3 pt-3">
          {conversations.map((conversation) => {
            const active = conversation.liveId !== null && selected === conversation.liveId;
            const stamp = conversationStamp(conversation.updatedAt);
            return (
              <Button key={conversation.key} type="button" variant={active ? "secondary" : "ghost"} disabled={conversation.liveId === null} onClick={() => { if (conversation.liveId !== null) onSelect(conversation.liveId); }} aria-pressed={active} className="relative h-auto min-h-14 w-full px-3 py-2 text-start">
                <span className="flex w-full min-w-0 items-center gap-3">
                  <span aria-hidden dir="ltr" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/60 font-mono text-[0.625rem] uppercase text-muted-foreground">{conversation.key.slice(0, 2)}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium leading-5 text-foreground">{t("conversation")}</span>
                    <code dir="ltr" title={conversation.key} className="truncate font-mono text-[0.6875rem] leading-4 text-muted-foreground">{conversation.key.slice(0, 8)}</code>
                  </span>
                  {stamp ? <time dateTime={stamp} className="shrink-0 font-mono text-[0.625rem] tabular-nums text-muted-foreground">{stamp}</time> : null}
                </span>
                {active ? <span aria-hidden className="ui-spectral absolute inset-y-2 start-0 w-0.5 rounded-full" /> : null}
              </Button>
            );
          })}
        </div>
        <div className="ui-rule mx-3" aria-hidden />
        <div className="px-3 pb-3 sm:px-4 sm:pb-4">{children}</div>
      </CardContent>
    </Card>
  );
}
`;
}

export function convexStartFormViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Form } from "@/components/ui/form";
import { useSurfaceTranslations } from "@/lib/translations";
import type { StartConversationFormState } from "../types";
export function StartConversationFormView({ state }: { state: StartConversationFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  const { form, error } = state;
  return (
    <form.AppForm>
      <Form form={form} className="flex flex-col gap-2">
        <form.AppField name="peerEmail">{(field) => <field.TextField label={t("peerEmail")} description={t("peerEmailHelp")} placeholder={t("peerEmail")} required />}</form.AppField>
        <form.SubmitButton variant="outline" pendingLabel={t("starting")}>{t("startDirectMessage")}</form.SubmitButton>
        {error ? <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert> : null}
      </Form>
    </form.AppForm>
  );
}
`;
}

export function convexThreadViewContent(): string {
  return `"use client";
import type * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Marker, MarkerContent } from "@/components/ui/chat";
import { Skeleton } from "@/components/ui/skeleton";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import type { MessagePage } from "../model";

export function ConvexMessageThreadView({ messages, typing, children }: { messages: MessagePage | undefined; typing: boolean; children: React.ReactNode }): React.JSX.Element {
  const locale = useSurfaceLocale();
  const t = useSurfaceTranslations("messaging");
  return (
    <Card className="flex min-h-[32rem] min-w-0 flex-col overflow-hidden">
      <CardHeader className="border-b border-border/70 pb-4">
        <CardTitle as="h2" className="text-base font-semibold tracking-[-0.015em]">{t("conversation")}</CardTitle>
        <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("participantOnly")}</p>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 p-0">
        <div className="flex max-h-[min(55vh,32rem)] flex-col gap-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {messages === undefined ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-label={t("loadingMessages")}>
              <Skeleton className="h-9 w-3/5" />
              <Skeleton className="h-14 w-4/5" />
              <Skeleton className="h-9 w-2/5" />
            </div>
          ) : messages.messages.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-10 text-center">
              <p className="text-sm font-medium text-foreground">{t("noMessages")}</p>
            </div>
          ) : (
            <ol role="log" aria-live="polite" aria-label={t("messagesLabel")} className="flex flex-col gap-3">
              {messages.messages.map((message, index) => {
                const previous = messages.messages[index - 1];
                const grouped = previous !== undefined && previous.senderId !== undefined && previous.senderId === message.senderId;
                const sentAt = message.createdAt !== undefined && Number.isFinite(message.createdAt) ? new Date(message.createdAt) : null;
                return (
                  <li key={message._id} className="flex min-w-0 flex-col gap-1">
                    {message.senderId !== undefined && !grouped ? (
                      <div className="flex flex-wrap items-center gap-x-2 text-[0.6875rem] leading-4 text-muted-foreground">
                        <span dir="ltr" className="font-mono tracking-[0.02em]">{message.senderId.slice(0, 8)}</span>
                        {sentAt ? <span aria-hidden className="h-3 w-px bg-border" /> : null}
                        {sentAt ? <time dateTime={sentAt.toISOString()} className="tabular-nums">{sentAt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</time> : null}
                      </div>
                    ) : null}
                    {message.body ? (
                      <div dir="auto" className="w-fit max-w-[min(100%,42rem)] whitespace-pre-wrap break-words rounded-2xl rounded-ss-md border border-border/70 bg-muted/50 px-3.5 py-2 text-sm leading-6 text-foreground [overflow-wrap:anywhere]">{message.body}</div>
                    ) : null}
                    {message.attachments.length ? (
                      <div className="flex flex-wrap gap-2">
                        {message.attachments.map((attachment) => (
                          <a key={attachment.id} href={attachment.url} className="inline-flex max-w-full items-center rounded-md border border-border/70 bg-card px-2.5 py-1.5 text-xs leading-5 text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                            <span dir="auto" className="truncate">{attachment.originalName}</span>
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
          {typing ? (
            <Marker>
              <MarkerContent className="flex items-center gap-2">
                <span aria-hidden className="flex items-center gap-0.5">{[0, 1, 2].map((dot) => <span key={dot} className="size-1 rounded-full bg-current motion-safe:animate-pulse" />)}</span>
                {t("typing")}
              </MarkerContent>
            </Marker>
          ) : null}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
`;
}

export function convexComposerViewContent(attachments: boolean): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Form } from "@/components/ui/form";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSurfaceTranslations } from "@/lib/translations";
import type { ConvexMessageFormState } from "../types";
export function ConvexMessageComposerView({ state }: { state: ConvexMessageFormState }): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  const { form, error, onBodyChanged } = state;
  return (
    <form.AppForm>
      <Form form={form} className="flex flex-col gap-2 border-t border-border/70 px-3 pb-3 pt-3 sm:px-4 sm:pb-4">
        {error ? <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert> : null}
        <form.Subscribe selector={(formState) => formState.isSubmitting}>
          {(pending) => (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <form.AppField name="body">
                {(field) => (
                  <Field className="min-w-0 flex-1">
                    <FieldLabel className="sr-only">{t("messagesLabel")}</FieldLabel>
                    <Input value={field.state.value} disabled={pending} placeholder={t("messagePlaceholder")} aria-label={t("messagesLabel")} onBlur={field.handleBlur} onChange={(event) => { field.handleChange(event.target.value); onBodyChanged(event.target.value); }} ${attachments ? "" : "required"} />
                  </Field>
                )}
              </form.AppField>
${attachments ? `              <form.AppField name="file">{(field) => <Field className="sm:max-w-[15rem]"><FieldLabel className="sr-only">{t("attach")}</FieldLabel><Input ref={state.fileInput} type="file" disabled={pending} aria-label={t("attach")} className="text-xs file:me-2 file:rounded-md file:border file:border-border file:bg-muted file:px-2 file:py-1 file:text-xs file:font-medium" onBlur={field.handleBlur} onChange={(event) => { const file = event.target.files?.[0] ?? null; state.onFileChanged(file); field.handleChange(file); }} /></Field>}</form.AppField>` : ""}
              <form.SubmitButton pendingLabel={t("sending")}>{t("send")}</form.SubmitButton>
            </div>
          )}
        </form.Subscribe>
      </Form>
    </form.AppForm>
  );
}
`;
}

export function convexScreenContent(): string {
  return `"use client";
import type * as React from "react";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useSurfaceTranslations } from "@/lib/translations";
import { useConvexInbox } from "./use-convex-inbox";
import { ConvexConversationSidebar } from "./components/conversation-sidebar";
import { StartConversationForm } from "./start-conversation-form";
import { ConvexMessageThread } from "./message-thread";
import type { InitialConversation } from "./model";
export function ConvexMessagesPage({ initialConversations = [] }: { initialConversations?: InitialConversation[] }): React.JSX.Element {
  const t = useSurfaceTranslations("messaging");
  const inbox = useConvexInbox(initialConversations);
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <div className="flex min-w-0 flex-col gap-7">
        <header className="flex max-w-[60ch] flex-col gap-2">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
          <p className="text-base leading-7 text-muted-foreground">{t("desktopDescription")}</p>
        </header>
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
          <ConvexConversationSidebar conversations={inbox.items} selected={inbox.selected} onSelect={inbox.select}><StartConversationForm key={inbox.generation} onStarted={inbox.select} /></ConvexConversationSidebar>
          {inbox.selected ? (
            <ConvexMessageThread key={inbox.generation + ":" + inbox.selected} conversationId={inbox.selected} />
          ) : (
            <Empty className="ui-frame min-h-[20rem]">
              <EmptyHeader>
                <EmptyTitle>{t("selectConversationShort")}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </div>
    </main>
  );
}
`;
}
