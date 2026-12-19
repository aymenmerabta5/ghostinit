import { file, type TemplateFile } from "../../../shared.js";
import { expoSettingsRouteContent } from "../settings/native-expo.js";
/**
 * Expo dashboard, settings, billing, not-found fragments - RNR + Uniwind className
 */
import { nativeI18nTemplate } from "../native-i18n.js";

function requireReplace(
  source: string,
  search: string,
  replacement: string,
  label: string,
): string {
  if (!source.includes(search)) throw new Error(`Expo dashboard could not rewrite the ${label}`);
  return source.replace(search, replacement);
}

export function expoDashboardContent(hasI18n = false, hasCapabilityNavigation = false): string {
  const i18n = nativeI18nTemplate(hasI18n, "dashboard");
  const navigation = nativeI18nTemplate(hasI18n, "navigation");
  const navigationHook =
    hasI18n && hasCapabilityNavigation
      ? requireReplace(navigation.hookLine, "const t", "const navigationT", "navigation hook")
      : "";
  const roleLabel = hasI18n
    ? '{role === "user" ? t("identity.roleUser") : role === "admin" || role === "superAdmin" ? t("identity.roleAdmin") : role}'
    : "{role}";
  return `import * as React from "react";
import { View, ScrollView } from "react-native";
import { Link } from "expo-router";
import { authClient } from "@/lib/auth-client";
import { SignOutButton } from "@/components/sign-out-button";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
${i18n.importLine}

function authUserRole(value: unknown): string {
  if (typeof value !== "object" || value === null) return "user";
  const role = Reflect.get(value, "role");
  return typeof role === "string" ? role : "user";
}

export default function DashboardScreen(): React.JSX.Element {
${i18n.hookLine}
${navigationHook}
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;

  if (isPending) {
    return (
      <View className="flex-1 gap-5 bg-background p-5">
        <View className="flex-row items-center gap-3">
          <View className="size-12 rounded-full bg-muted" />
          <View className="gap-2">
            <View className="h-4 w-32 rounded bg-muted" />
            <View className="h-3 w-44 rounded bg-muted" />
          </View>
        </View>
        <View className="h-20 rounded-xl border border-border/70 bg-card" />
        <View className="h-32 rounded-xl border border-border/70 bg-card" />
      </View>
    );
  }

  if (!user) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-6">
        <Text accessibilityRole="header" className="text-center text-xl font-semibold tracking-tight">${i18n.child("unauthenticatedTitle", "Your workspace, ready when you are")}</Text>
        <View className="h-px w-12 bg-primary" />
        <Text className="max-w-[34ch] text-center text-sm leading-5 text-muted-foreground">${i18n.child("unauthenticatedDescription", "Sign in or create an account to open the control plane.")}</Text>
        <View className="mt-3 w-full max-w-[20rem] gap-2">
          <Link href="/auth/sign-in" asChild><Button><Text>${i18n.child("signIn", "Sign in")}</Text></Button></Link>
          <Link href="/auth/sign-up" asChild><Button variant="outline"><Text>${i18n.child("createAccount", "Create account")}</Text></Button></Link>
        </View>
      </View>
    );
  }

  const displayName = user.name?.trim() || user.email || "";
  const initials = displayName.split(/\\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "U";
  const role = authUserRole(user);

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="pb-12">
      <View className="w-full max-w-[960px] self-center gap-6 px-5 pt-6">
        <View className="gap-4">
          <View className="flex-row items-center gap-3">
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="size-12 items-center justify-center rounded-full bg-accent">
              <Text className="text-base font-semibold text-accent-foreground">{initials}</Text>
            </View>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text accessibilityRole="header" className="text-[22px] font-semibold leading-tight tracking-tight">{displayName}</Text>
              <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>{String(user?.email ?? "")}</Text>
            </View>
            <Badge variant="secondary"><Text>${roleLabel}</Text></Badge>
          </View>
          <Text className="text-sm leading-5 text-muted-foreground">${i18n.child("single.description", "Your account, your workspace, and the tools to keep moving.")}</Text>
          <View className="flex-row flex-wrap gap-2">
            <Link href="/settings" asChild><Button size="sm"><Text>${i18n.child("identity.editProfile", "Edit profile")}</Text></Button></Link>
            <SignOutButton />
          </View>
        </View>
        <View className="h-px bg-border/70" />
        <View className="gap-3">
          <Text className="text-[13px] font-medium text-muted-foreground">${i18n.child("actions.title", "Quick actions")}</Text>
          <Card>
            <CardContent className="gap-2 py-4">
              <Link href="/billing" asChild><Button variant="outline"><Text>${i18n.child("actions.manageBilling", "Manage billing")}</Text></Button></Link>
              <Link href="/settings" asChild><Button variant="outline"><Text>${i18n.child("actions.security", "Security & 2FA")}</Text></Button></Link>
            </CardContent>
          </Card>
        </View>
      </View>
    </ScrollView>
  );
}
`;
}

export function expoSettingsContent(_hasI18n = false, _hasEmail = true): string {
  return expoSettingsRouteContent();
}

function expoNotFoundScreenContent(hasI18n = false): string {
  const i18n = nativeI18nTemplate(hasI18n, "errors");
  return `import * as React from "react";
import { View } from "react-native";
import { Link } from "expo-router";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
${i18n.importLine}

export function NotFoundScreen(): React.JSX.Element {
${i18n.hookLine}
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background p-6">
      <Text accessibilityRole="header" className="text-center text-2xl font-semibold tracking-tight">${i18n.child("notFoundTitle", "Not found")}</Text>
      <View className="h-px w-12 bg-primary" />
      <Text className="max-w-[34ch] text-center text-sm leading-5 text-muted-foreground">${i18n.child("notFoundDescription", "This screen does not exist.")}</Text>
      <View className="mt-3 w-full max-w-[20rem]">
        <Link href="/" asChild><Button><Text>${i18n.child("backHome", "Go home")}</Text></Button></Link>
      </View>
    </View>
  );
}
`;
}

export function expoNotFoundContent(_hasI18n = false): string {
  return 'export { NotFoundScreen as default } from "@/features/system/not-found";\n';
}
export function expoSystemFiles(packageRoot: string, hasI18n: boolean): TemplateFile[] {
  const prefix = packageRoot ? packageRoot + "/" : "";
  return [
    file(`${prefix}app/+not-found.tsx`, expoNotFoundContent(hasI18n)),
    file(`${prefix}src/features/system/not-found.tsx`, expoNotFoundScreenContent(hasI18n)),
  ];
}
