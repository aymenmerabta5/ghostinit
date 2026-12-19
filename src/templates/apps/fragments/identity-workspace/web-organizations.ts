import { identityWorkspaceWebI18n } from "./web-i18n.js";

export function identityWorkspaceOrganizationsCardContent(hasI18n = false): string {
  const i18n = identityWorkspaceWebI18n(hasI18n);
  return `"use client";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { FieldGroup } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
${i18n.importLine}
import type { WorkspaceOrganizations } from "../use-workspace-organizations";

interface OrganizationsCardProps {
  model: WorkspaceOrganizations;
}

function organizationInitials(name: string): string {
  const parts = name.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
  return parts.map((part) => part.charAt(0)).join("").toUpperCase() || "•";
}

export function OrganizationsCard({ model }: OrganizationsCardProps): React.JSX.Element {
${i18n.hookLine}
  const { form, organizationId, organizations, pending } = model;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">${i18n.child("organizations")}</CardTitle>
        <CardDescription>${i18n.child("organizationsDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {model.loading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-14 w-full" aria-hidden="true" />
            <Skeleton className="h-14 w-full" aria-label={${i18n.value("loadingOrganizations")}} />
          </div>
        ) : model.ready && organizations.length === 0 ? (
          <Empty className="ui-halo border-dashed px-4 py-8">
            <EmptyHeader>
              <EmptyTitle>${i18n.child("noOrganizations")}</EmptyTitle>
              <EmptyDescription>${i18n.child("noOrganizationsDescription")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
        {organizations.length > 0 ? (
          <div className="flex flex-col divide-y divide-border overflow-hidden rounded-md border border-border">
            {organizations.map((organization) => {
              const active = organization.id === organizationId;
              return (
                <Button
                  key={organization.id}
                  type="button"
                  variant="ghost"
                  aria-pressed={active}
                  onClick={() => model.select(organization.id)}
                  className={"relative h-auto min-w-0 justify-start gap-3 rounded-none border-0 px-3 py-3 text-start whitespace-normal " + (active ? "bg-primary/5 hover:bg-primary/10" : "")}
                >
                  {active ? <span aria-hidden="true" className="ui-spectral absolute inset-y-2 start-0 w-0.5 rounded-full" /> : null}
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.02em] text-muted-foreground">{organizationInitials(organization.name)}</span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="max-w-full wrap-anywhere text-sm font-medium leading-5">{organization.name}</span>
                    <span dir="ltr" className="max-w-full wrap-anywhere text-start font-mono text-[0.6875rem] leading-4 text-muted-foreground">{organization.slug}</span>
                  </span>
                </Button>
              );
            })}
          </div>
        ) : null}
        {organizationId ? <Button variant="outline" className="self-start" disabled={pending} onClick={model.activate}>${i18n.child("useOrganization")}</Button> : null}
        <Separator />
        <form.AppForm>
          <Form form={form} className="flex flex-col gap-4">
            <FieldGroup className="gap-4">
              <form.AppField name="name">{(field) => <field.TextField label={t("organizationName")} required maxLength={120} />}</form.AppField>
              <form.AppField name="slug">{(field) => <field.TextField label={t("organizationSlug")} placeholder={t("organizationSlugPlaceholder")} required minLength={2} maxLength={80} />}</form.AppField>
            </FieldGroup>
            <form.SubmitButton className="self-start" disabled={pending}>${i18n.child("createOrganization")}</form.SubmitButton>
          </Form>
        </form.AppForm>
      </CardContent>
    </Card>
  );
}
`;
}
