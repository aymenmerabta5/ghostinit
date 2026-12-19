/** Shared generated OAuth controls used by both identity forms. */
export function authOAuthButtonsContent(): string {
  return `"use client";

import type * as React from "react";
import { Button } from "@/components/ui/button";
import type { IdentityOAuthProvider } from "@/lib/auth-model";

export interface AuthOAuthButtonsProps {
  googleLabel: string;
  githubLabel: string;
  separatorLabel: string;
  onSelect: (provider: IdentityOAuthProvider) => void | Promise<void>;
  disabled?: boolean;
}

export function AuthOAuthButtons({ googleLabel, githubLabel, separatorLabel, onSelect, disabled = false }: AuthOAuthButtonsProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      {separatorLabel ? (
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
          <span className="text-xs font-medium text-muted-foreground">{separatorLabel}</span>
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" className="w-full" disabled={disabled} onClick={() => void onSelect("google")}>{googleLabel}</Button>
        <Button type="button" variant="outline" className="w-full" disabled={disabled} onClick={() => void onSelect("github")}>{githubLabel}</Button>
      </div>
    </div>
  );
}
`;
}
