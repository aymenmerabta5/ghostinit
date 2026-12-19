import { file, type TemplateFile } from "../../shared.js";

export function nativeFormFieldContent(): string {
  return `import type * as React from "react";
import { View, type TextInputProps } from "react-native";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

function firstError(errors: readonly unknown[]): string | null {
  for (const error of errors) {
    if (typeof error === "string" && error) return error;
    if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  }
  return null;
}

export interface NativeFormFieldProps {
  label: string; value: string; onChange(value: string): void; onBlur(): void; errors: readonly unknown[];
  secureTextEntry?: boolean; disabled?: boolean; maxLength?: number; description?: string; placeholder?: string;
  keyboardType?: TextInputProps["keyboardType"]; autoCapitalize?: TextInputProps["autoCapitalize"];
}

export function NativeFormField({ label, value, onChange, onBlur, errors, secureTextEntry, disabled, maxLength, description, placeholder, keyboardType, autoCapitalize }: NativeFormFieldProps): React.JSX.Element {
  const error = firstError(errors);
  return (
    <View className="gap-2">
      <Text className="text-sm font-medium leading-5 text-foreground">{label}</Text>
      <Input
        accessibilityLabel={label}
        accessibilityHint={description}
        value={value}
        onChangeText={onChange}
        onBlur={onBlur}
        secureTextEntry={secureTextEntry}
        editable={!disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        className={cn(error && "border-destructive", disabled && "opacity-50")}
      />
      {description ? <Text className="text-xs leading-4 text-muted-foreground">{description}</Text> : null}
      {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sm leading-5 text-destructive">{error}</Text> : null}
    </View>
  );
}
`;
}

export function nativeFormFieldFiles(sourceRoot: string): TemplateFile[] {
  return [file(`${sourceRoot}/components/form-fields/native-field.tsx`, nativeFormFieldContent())];
}
