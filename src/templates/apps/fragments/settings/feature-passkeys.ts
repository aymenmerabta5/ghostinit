import { file, type TemplateFile } from "../../../shared.js";

function managementContent(): string {
  return `"use client";
import { useAppForm } from "@/components/ui/form";
import { toast } from "sonner";
import { z } from "zod";
import { isIdentityRecentAuthenticationError } from "@/lib/auth-model";
import { useSurfaceTranslations } from "@/lib/translations";
import { usePasskeyListQuery } from "./queries";
import { usePasskeyMutation } from "./mutations";
import type { PasskeySummary } from "./model";

export function usePasskeyManagement() {
  const t = useSurfaceTranslations("settings");
  const query = usePasskeyListQuery();
  const mutation = usePasskeyMutation();
  const form = useAppForm({ defaultValues: { name: "" }, onSubmit: async ({ value }) => {
    const result = await mutation.run({ kind: "register", name: value.name.trim() || undefined });
    if (result.status !== "success" || !result.isCurrent()) return;
    form.reset(); toast.success(t("passkeys.registered"));
  } });
  const error = query.error ?? mutation.error;
  return { form, passkeys: query.data ?? [], loading: query.isPending, refreshing: query.isFetching, readSucceeded: query.isSuccess,
    error: error ? (isIdentityRecentAuthenticationError(error.cause) ? t("passkeys.reauthenticate") : t("passkeys.genericError")) : null,
    retry: () => { void query.refetch(); } };
}

export function usePasskeyEditor(passkey: PasskeySummary) {
  const t = useSurfaceTranslations("settings");
  const mutation = usePasskeyMutation();
  const form = useAppForm({ defaultValues: { name: passkey.name ?? t("passkeys.unnamed") },
    validators: { onSubmit: z.object({ name: z.string().trim().min(1, t("passkeys.nameRequired")).max(64) }) },
    onSubmit: async ({ value }) => {
      const result = await mutation.run({ kind: "rename", id: passkey.id, name: value.name.trim() });
      if (result.status === "success" && result.isCurrent()) toast.success(t("passkeys.renamed"));
    } });
  async function remove(): Promise<void> {
    const result = await mutation.run({ kind: "delete", id: passkey.id });
    if (result.status === "success" && result.isCurrent()) toast.success(t("passkeys.deleted"));
  }
  return { form, remove, pending: mutation.isPending,
    error: mutation.error ? (isIdentityRecentAuthenticationError(mutation.error.cause) ? t("passkeys.reauthenticate") : t("passkeys.genericError")) : null };
}
export type PasskeyManagement = ReturnType<typeof usePasskeyManagement>;
export type PasskeyEditor = ReturnType<typeof usePasskeyEditor>;
`;
}

function cardContent(): string {
  return `"use client";
import type * as React from "react";
import { usePasskeyManagement, usePasskeyEditor } from "./use-passkey-management";
import { PasskeyView, PasskeyRowView } from "./components/passkey-view";
import type { PasskeySummary } from "./model";
export function PasskeyCard(): React.JSX.Element {
  const model = usePasskeyManagement();
  return <PasskeyView model={model}>{model.passkeys.map((passkey) => <PasskeyRow key={passkey.id} passkey={passkey} />)}</PasskeyView>;
}
function PasskeyRow({ passkey }: { passkey: PasskeySummary }): React.JSX.Element {
  const model = usePasskeyEditor(passkey);
  return <PasskeyRowView model={model} passkey={passkey} />;
}
`;
}

function viewContent(): string {
  return `"use client";
import type * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { useSurfaceLocale, useSurfaceTranslations } from "@/lib/translations";
import type { PasskeyManagement, PasskeyEditor } from "../use-passkey-management";
import type { PasskeySummary } from "../model";

interface PasskeyViewProps {
  model: PasskeyManagement;
  children: React.ReactNode;
}

export function PasskeyView({ model, children }: PasskeyViewProps): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const common = useSurfaceTranslations("common");
  const { form } = model;
  const hasPasskeys = model.passkeys.length > 0;
  const registration = <form.AppForm>
    <Form form={form} className="grid w-full gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <form.AppField name="name">{(field) => <field.TextField label={t("passkeys.namePlaceholder")} maxLength={64} />}</form.AppField>
      <form.SubmitButton className="w-auto" pendingLabel={t("passkeys.registering")}>{t("passkeys.register")}</form.SubmitButton>
    </Form>
  </form.AppForm>;
  return <section className="flex min-w-0 flex-col gap-5">
    <header className="flex flex-col gap-2">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em]">{t("passkeys.title")}</h2>
        {model.readSucceeded || hasPasskeys ? <Badge variant="secondary">{model.passkeys.length}</Badge> : null}
      </div>
      <p className="max-w-[60ch] text-sm leading-6 text-muted-foreground">{t("passkeys.description")}</p>
    </header>
    {model.error ? <Alert variant="destructive">
      <AlertTitle>{t("passkeys.errorTitle")}</AlertTitle>
      <AlertDescription>{model.error}</AlertDescription>
      <Button type="button" variant="outline" disabled={model.refreshing} onClick={model.retry}>{common("retry")}</Button>
    </Alert> : null}
    {model.loading ? <div role="status" aria-label={common("loading")} aria-busy={true} className="flex flex-col gap-3 py-4">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-24" />
    </div> : model.readSucceeded && !hasPasskeys ? <div className="ui-halo flex flex-col gap-5">
      <p className="text-base font-semibold">{t("passkeys.empty")}</p>
      <div className="w-full max-w-md">{registration}</div>
    </div> : <>
      {registration}
      {hasPasskeys ? <div className="divide-y divide-border/70">{children}</div> : null}
    </>}
  </section>;
}

interface PasskeyRowProps {
  model: PasskeyEditor;
  passkey: PasskeySummary;
}

export function PasskeyRowView({ model, passkey }: PasskeyRowProps): React.JSX.Element {
  const t = useSurfaceTranslations("settings");
  const locale = useSurfaceLocale();
  const { form } = model;
  const name = passkey.name ?? t("passkeys.unnamed");
  const deviceLabel = passkey.backedUp ? t("passkeys.backedUp") : passkey.deviceType === "singleDevice" ? t("passkeys.deviceBound") : passkey.deviceType === "multiDevice" ? t("passkeys.backupEligible") : t("passkeys.unknownDevice");
  return <div className="flex flex-col gap-4 py-4 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="truncate text-sm font-medium">{name}</p>
        <Badge variant="outline">{deviceLabel}</Badge>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{t("passkeys.createdAt", { date: new Date(passkey.createdAt).toLocaleDateString(locale) })}</p>
    </div>
    <div className="flex w-full flex-col gap-3 lg:max-w-sm">
      <form.AppForm>
        <Form form={form} className="flex flex-col gap-3">
          <form.AppField name="name">{(field) => <field.TextField label={t("passkeys.renameLabel")} required maxLength={64} />}</form.AppField>
          <div className="flex flex-wrap gap-2">
            <form.SubmitButton variant="outline" disabled={model.pending}>{t("passkeys.rename")}</form.SubmitButton>
            <Button type="button" variant="destructive" disabled={model.pending} onClick={() => void model.remove()}>{t("passkeys.delete")}</Button>
          </div>
        </Form>
      </form.AppForm>
      {model.error ? <Alert variant="destructive"><AlertTitle>{t("passkeys.errorTitle")}</AlertTitle><AlertDescription>{model.error}</AlertDescription></Alert> : null}
    </div>
  </div>;
}
`;
}

export function settingsPasskeyFeatureFiles(root: string): TemplateFile[] {
  return [
    file(`${root}/use-passkey-management.ts`, managementContent()),
    file(`${root}/passkey-card.tsx`, cardContent()),
    file(`${root}/components/passkey-view.tsx`, viewContent()),
  ];
}
