import { file, type TemplateFile } from "../../../shared.js";
import { agentScreenContent, agentWorkspaceContent } from "./page-content.js";

export function agentHeaderContent(): string {
  return `"use client";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { useSurfaceTranslations } from "@/lib/translations";

export function AgentHeader(): React.JSX.Element {
  const t = useSurfaceTranslations("agent");
  return <header className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2rem]">{t("title")}</h1>
      <Badge variant="outline" className="rounded-full font-mono text-[0.6875rem] leading-4 tracking-[0.02em]">{t("durableBadge")}</Badge>
    </div>
    <p className="max-w-[60ch] text-base leading-7 text-muted-foreground">{t("webDescription")}</p>
    <div aria-hidden className="flex h-0.5 w-16 overflow-hidden rounded-full">
      <span className="h-full flex-[3] bg-primary" />
      <span className="h-full flex-[2] bg-primary/60" />
      <span className="h-full flex-[1] bg-primary/30" />
    </div>
  </header>;
}
`;
}

export function agentMarkdownContent(): string {
  return `"use client";
import type * as React from "react";
import { code } from "@streamdown/code";
import { Streamdown } from "streamdown";
import { cn } from "@/lib/utils";

const plugins = { code };

/**
 * Assistant answers arrive as Markdown while the model is still streaming.
 * Streamdown closes unterminated fences/tables on the fly, renders GFM, and
 * highlights fenced code with Shiki. Raw HTML is sanitised by the package.
 */
export function AgentMarkdown({ text, streaming = false, className }: { text: string; streaming?: boolean; className?: string }): React.JSX.Element {
  return <Streamdown
    className={cn("agent-markdown max-w-none whitespace-normal text-[0.95rem] leading-7 text-foreground/90 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-3 [&_blockquote]:border-s-2 [&_blockquote]:border-border [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_h1]:mb-3 [&_h1]:mt-5 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:my-3 [&_pre]:my-3 [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-border [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-2 [&_th]:py-1 [&_th]:text-start [&_ul]:my-3 [&_ul]:list-disc [&_ul]:ps-5", className)}
    plugins={plugins}
    dir="auto"
    mode={streaming ? "streaming" : "static"}
    isAnimating={streaming}
    parseIncompleteMarkdown
    lineNumbers={false}
    codeBlockMaxHeight={0}
    tableMaxHeight={0}
  >
    {text}
  </Streamdown>;
}
`;
}

export function agentTranscriptContent(): string {
  return `"use client";
import type * as React from "react";
import { Bubble, BubbleContent, Marker, MarkerContent, Message, MessageContent, MessageHeader, MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from "@/components/ui/chat";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useSurfaceTranslations } from "@/lib/translations";
import { AgentMarkdown } from "./agent-markdown";

interface AgentMessage {
  id: string;
  role: string;
  parts: readonly { type: string; text?: string }[];
}

export function AgentTranscript({ messages, streaming }: { messages: readonly AgentMessage[]; streaming: boolean }): React.JSX.Element {
  const t = useSurfaceTranslations("agent");
  return <MessageScrollerProvider autoScroll><MessageScroller className="min-h-64 max-h-[52svh] rounded-lg border border-border bg-card"><MessageScrollerViewport><MessageScrollerContent role="log" aria-live="polite" aria-label={t("conversationLabel")} className="gap-6 p-4 sm:p-6">
    {messages.length === 0 ? <Empty className="border-0 bg-transparent px-4 py-10"><EmptyHeader><EmptyTitle className="text-balance">{t("empty")}</EmptyTitle><EmptyDescription className="max-w-[48ch] text-balance">{t("conversationDescription")}</EmptyDescription></EmptyHeader></Empty> : messages.map((message) => (
      <MessageScrollerItem key={message.id} messageId={message.id} scrollAnchor={message.role === "user"}><Message align={message.role === "user" ? "end" : "start"}><MessageContent className={message.role === "user" ? "max-w-[85%]" : "max-w-[92%]"}><MessageHeader className={message.role === "user" ? "text-end font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-muted-foreground" : "font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-muted-foreground"}>{message.role}</MessageHeader><Bubble align={message.role === "user" ? "end" : "start"} variant={message.role === "user" ? "secondary" : "ghost"} className={message.role === "user" ? "" : "px-0 py-0"}><BubbleContent>{message.parts.map((part, index) => part.type === "text" ? <AgentMarkdown key={message.id + "-text-" + String(index)} text={part.text ?? ""} streaming={streaming && message.role !== "user"} /> : null)}</BubbleContent></Bubble></MessageContent></Message></MessageScrollerItem>
    ))}
    {streaming ? <MessageScrollerItem messageId="streaming"><Marker variant="separator"><MarkerContent className="motion-safe:animate-pulse">{t("streaming")}</MarkerContent></Marker></MessageScrollerItem> : null}
  </MessageScrollerContent></MessageScrollerViewport><MessageScrollerButton /></MessageScroller></MessageScrollerProvider>;
}
`;
}

export function agentPromptContent(): string {
  return `"use client";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSurfaceTranslations } from "@/lib/translations";

export function AgentPrompt({ busy, input, onInputChange, onSend }: { busy: boolean; input: string; onInputChange(input: string): void; onSend(): void }): React.JSX.Element {
  const t = useSurfaceTranslations("agent");
  return <form onSubmit={(event) => { event.preventDefault(); onSend(); }}>
    <FieldGroup><Field><FieldLabel htmlFor="agent-message">{t("messageLabel")}</FieldLabel>
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 sm:flex-row sm:items-center">
        <Input id="agent-message" value={input} onChange={(event) => onInputChange(event.target.value)} placeholder={busy ? t("workingPlaceholder") : t("messagePlaceholder")} disabled={busy} className="min-w-0 flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0" />
        <Button className="shrink-0" type="submit" disabled={busy || !input.trim()}>{busy ? t("working") : t("send")}</Button>
      </div>
    </Field></FieldGroup>
  </form>;
}
`;
}

export function agentComponentFiles(mode: "single" | "monorepo"): TemplateFile[] {
  const root = mode === "single" ? "src" : "apps/web/src";
  return [
    file(`${root}/features/agent/page.tsx`, agentScreenContent()),
    file(`${root}/features/agent/components/agent-workspace.tsx`, agentWorkspaceContent()),
    file(`${root}/features/agent/components/agent-header.tsx`, agentHeaderContent()),
    file(`${root}/features/agent/components/agent-markdown.tsx`, agentMarkdownContent()),
    file(`${root}/features/agent/components/agent-transcript.tsx`, agentTranscriptContent()),
    file(`${root}/features/agent/components/agent-prompt.tsx`, agentPromptContent()),
    file(
      `${root}/features/agent/queries.ts`,
      `import { useEveAgent } from "eve/react";

// eve appends its fixed /eve/v1 route prefix to host. Keep host at the
// /api/agent facade prefix; the facade serves it alongside the canonical
// /harness/v1 base and owns authentication, admission, and session ownership.
export function useAgentSession() { return useEveAgent({ host: "/api/agent" }); }
`,
    ),
    file(
      `${root}/features/agent/mutations.ts`,
      `import type { useAgentSession } from "./queries";

export function sendAgentPrompt(agent: ReturnType<typeof useAgentSession>, input: string) { return agent.send(input); }
`,
    ),
    file(
      `${root}/features/agent/use-agent-conversation.ts`,
      `"use client";
import { useAppForm, useStore } from "@/components/ui/form";
import { useAgentSession } from "./queries";
import { sendAgentPrompt } from "./mutations";

export function useAgentConversation() {
  const agent = useAgentSession();
  const busy = agent.status === "submitted" || agent.status === "streaming";
  const form = useAppForm({ defaultValues: { input: "" }, onSubmit: async ({ value }): Promise<void> => {
    if (!value.input.trim() || busy) return;
    const sending = sendAgentPrompt(agent, value.input);
    form.reset();
    try { await sending; } catch { /* The Agent SDK owns the stream error shown by the feature. */ }
  } });
  const input = useStore(form.store, state => state.values.input);
  const setInput = (value: string): void => { form.setFieldValue("input", value); };
  return { input, setInput, submit: () => { void form.handleSubmit(); }, busy, messages: agent.data.messages, streaming: agent.status === "streaming", error: agent.error };
}
`,
    ),
  ];
}
