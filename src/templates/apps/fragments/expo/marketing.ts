import { file, type TemplateFile } from "../../../shared.js";
import { nativeI18nTemplate } from "../native-i18n.js";

export interface ExpoMarketingOptions {
  readonly hasAuth: boolean;
  readonly hasApi: boolean;
  readonly hasBilling: boolean;
  readonly hasI18n?: boolean;
}

function expoMarketingScreenContent(options: ExpoMarketingOptions): string {
  const { hasAuth, hasApi, hasBilling } = options;
  const hasI18n = options.hasI18n ?? false;
  const i18n = nativeI18nTemplate(hasI18n, "marketing");
  const i18nImport = hasI18n ? 'import { LocaleSwitcher, useTranslations } from "@/lib/i18n";' : "";
  const localeSwitcher = hasI18n
    ? '          <View className="flex-row justify-end"><LocaleSwitcher /></View>\n'
    : "";
  const authImports = hasAuth
    ? `import { Link } from 'expo-router';
import { Button } from '@/components/ui/button';`
    : "";
  const authActions = hasAuth
    ? `          <View className="gap-2">
            <Link href="/auth/sign-up" asChild><Button><Text>${i18n.child("ctaSignUp", "Sign up")}</Text></Button></Link>
            <Link href="/auth/sign-in" asChild><Button variant="outline"><Text>${i18n.child("ctaSignIn", "Sign in")}</Text></Button></Link>
          </View>`
    : "";
  const capabilityRows = [
    `<CapabilityRow title={${i18n.value("single.tokensTitle", "One design, down to the details")}} description={${i18n.value("single.tokensDescription", "Shared colors, typography, and controls bring every screen together. Light and dark, from the start.")}} />`,
    hasApi
      ? `<CapabilityRow title={${i18n.value("features.apiTitle", "Connected, with confidence")}} description={${i18n.value("features.apiDescriptionNext", "Typed oRPC calls connect your interface to application operations.")}} />`
      : "",
    hasBilling
      ? `<CapabilityRow title={${i18n.value("features.billingTitle", "Billing that fits")}} description={${i18n.value("features.billingDescription", "Your selected payment providers share consistent checkout and account workflows.")}} />`
      : "",
  ].filter(Boolean);
  const capabilityPanel = `            <View className="overflow-hidden rounded-xl border border-border/70 bg-card">
              ${capabilityRows.join('\n              <View className="h-px bg-border/70" />\n              ')}
            </View>`;
  return `import type * as React from 'react';
import { View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
${authImports}
import { Text } from '@/components/ui/text';
${hasAuth ? "" : "import { BrandWordmark } from '@/components/brand-wordmark';"}
${i18nImport}

function CapabilityRow({ title, description }: { title: string; description: string }): React.JSX.Element {
  return (
    <View className="gap-1 px-4 py-4">
      <Text className="text-base font-medium tracking-tight text-foreground">{title}</Text>
      <Text className="text-sm leading-5 text-muted-foreground">{description}</Text>
    </View>
  );
}

export function MarketingScreen(): React.JSX.Element {
${i18n.hookLine}
  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <ScrollView className="flex-1" contentContainerClassName="pb-12">
        <View className="w-full max-w-xl self-center gap-7 px-5 pt-10">
${localeSwitcher}${hasAuth ? "" : "          <BrandWordmark />\n"}
          <View className="gap-3">
            <Text accessibilityRole="header" className="text-[2.25rem] font-semibold leading-[2.5rem] tracking-[-0.03em] text-foreground">
              ${i18n.child("hero.title", "Your next idea,")}{"\\n"}
              <Text className="text-primary">${i18n.child("hero.titleAccent", "with a head start.")}</Text>
            </Text>
            <Text className="text-base leading-6 text-muted-foreground">${i18n.child("heroSubtitle", "A clear foundation for your next application, with shared design and the capabilities you choose.")}</Text>
          </View>
${authActions}
          <View className="gap-3">
            <View className="h-px bg-border/70" />
${capabilityPanel}
          </View>
          <Text className="text-center text-xs text-muted-foreground">${i18n.child("footer.tagline", "Made with GhostInit. Make it your own.")}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
`;
}

export function buildExpoMarketingContent(_options: ExpoMarketingOptions): string {
  return 'export { MarketingScreen as default } from "@/features/marketing/screen";\n';
}
export function expoMarketingFiles(
  packageRoot: string,
  options: ExpoMarketingOptions,
): TemplateFile[] {
  const prefix = packageRoot ? packageRoot + "/" : "";
  return [
    file(`${prefix}app/index.tsx`, buildExpoMarketingContent(options)),
    file(`${prefix}src/features/marketing/screen.tsx`, expoMarketingScreenContent(options)),
  ];
}
