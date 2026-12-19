import { uiUtilsContent } from "../ui/utils.js";
import { file, type TemplateFile } from "../shared.js";
import { expoAuthClientContent, expoOrpcClientContent } from "./fragments/expo/orpc.js";
import { identityPureClientFiles } from "./fragments/auth/client-validation.js";
import { platformSurfaceTranslationFiles } from "./fragments/platform-surface-translations.js";
import { nativeFormFieldFiles } from "./fragments/native-form-fields.js";
import {
  expoHeaderContent,
  expoSignOutButtonContent,
  expoShellFeatureFiles,
} from "./fragments/expo/header.js";
import { rnrAllFiles } from "./fragments/expo/rnr/index.js";
import {
  expoNativeQueryClientContent,
  expoOfflineHookContent,
  expoPushHookContent,
} from "./fragments/expo/native.js";
import { convexClientProviderExpoContent } from "./fragments/convex-providers.js";
import { expoAnalyticsFiles } from "./fragments/expo/analytics.js";
import {
  expoHarnessFiles,
  harnessProtocolAcceptanceFile,
  harnessProtocolFile,
} from "./fragments/harness/index.js";
import { platformI18nFiles } from "./fragments/platform-i18n.js";
import { resolveExpoCapabilities, type ExpoFeatureInput } from "./expo-core.js";
import { nativeQueryRegressionFile } from "./fragments/expo/query-tests.js";
import { canonicalQueryAuthHookContent } from "./fragments/query-auth.js";

function headerContent(
  hasBilling: boolean,
  hasI18n: boolean,
  hasHarness: boolean,
  hasPdf: boolean,
): string {
  const content = expoHeaderContent(hasI18n, hasHarness, hasPdf);
  if (hasBilling) return content;
  const billingLabel = hasI18n ? '{t("billing")}' : "Billing";
  const billingTab = `          <Link href="/billing" asChild><Button variant="ghost" size="sm"><Text>${billingLabel}</Text></Button></Link>\n`;
  const stripped = content.replace(billingTab, "");
  if (stripped.includes('href="/billing"')) {
    throw new Error("Expo header billing tab could not be removed for a billing-free app");
  }
  return stripped;
}

export function expoComponentFiles(input: ExpoFeatureInput = false): TemplateFile[] {
  const capabilities = resolveExpoCapabilities(input, true);
  const files: TemplateFile[] = [
    file("apps/mobile/src/lib/utils.ts", uiUtilsContent()),
    file("apps/mobile/src/lib/query-client.ts", expoNativeQueryClientContent()),
    nativeQueryRegressionFile(),
    ...rnrAllFiles(),
    file("apps/mobile/src/hooks/use-copy.ts", expoUseCopyHook()),
    file("apps/mobile/src/hooks/use-offline.ts", expoOfflineHookContent()),
  ];

  if (capabilities.hasAuth) {
    files.push(
      ...identityPureClientFiles("apps/mobile/src"),
      ...platformSurfaceTranslationFiles("apps/mobile/src", capabilities.hasI18n),
      ...nativeFormFieldFiles("apps/mobile/src"),
      file(
        "apps/mobile/src/lib/auth-client.ts",
        expoAuthClientContent(
          "__PROJECT_NAME__",
          capabilities.isConvex,
          "monorepo",
          capabilities.hasEmail,
        ),
      ),
      ...expoShellFeatureFiles(
        "apps/mobile/src",
        headerContent(
          capabilities.hasBilling,
          capabilities.hasI18n,
          capabilities.hasHarness,
          capabilities.hasPdf,
        ),
        capabilities.hasI18n,
      ),
      file(
        "apps/mobile/src/components/sign-out-button.tsx",
        expoSignOutButtonContent(capabilities.hasI18n),
      ),
      file("apps/mobile/src/hooks/use-auth.ts", expoUseAuthHook()),
    );
  }
  if (capabilities.hasApi) {
    files.push(
      file("apps/mobile/src/lib/orpc.ts", expoOrpcClientContent({ hasAuth: capabilities.hasAuth })),
    );
  }
  if (capabilities.hasAuth && capabilities.hasApi) {
    files.push(file("apps/mobile/src/lib/query-auth-scope.ts", canonicalQueryAuthHookContent()));
  }
  if (capabilities.hasAnalytics) {
    files.push(...expoAnalyticsFiles("monorepo"));
  }
  if (capabilities.hasHarness) {
    files.push(
      harnessProtocolFile("expo", "monorepo"),
      ...expoHarnessFiles("monorepo", capabilities.hasI18n),
      harnessProtocolAcceptanceFile("expo", "monorepo"),
    );
  }
  if (capabilities.hasI18n) {
    files.push(...platformI18nFiles("expo", "monorepo"));
  }
  if (capabilities.hasNotifications) {
    files.push(file("apps/mobile/src/hooks/use-push.ts", expoPushHookContent()));
  }
  if (capabilities.isConvex) {
    files.push(
      file(
        "apps/mobile/src/components/convex-client-provider.tsx",
        convexClientProviderExpoContent(capabilities.hasAuth),
      ),
    );
  }

  return files;
}

function expoUseAuthHook(): string {
  return `import { authClient } from "../lib/auth-client";

export function useAuth() {
  const { data: session, isPending, error, refetch } = authClient.useSession();

  return {
    session: session ?? null,
    user: session?.user ?? null,
    isPending,
    isAuthenticated: !!session?.user,
    error: error ?? null,
    refetch,
  };
}
`;
}

function expoUseCopyHook(): string {
  return `import * as React from "react";
import * as Clipboard from "expo-clipboard";
import type { UseCopyReturn } from "@repo/kernel";

export function useCopy(): UseCopyReturn {
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const copy = React.useCallback(async (text: string): Promise<boolean> => {
    setError(null);
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => setCopied(false), 2000);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Copy failed");
      return false;
    }
  }, []);

  return { copy, copied, error };
}
`;
}
