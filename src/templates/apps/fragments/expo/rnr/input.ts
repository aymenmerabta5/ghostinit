export function rnrInputContent(): string {
  return `import * as React from "react";
import { TextInput, type TextInputProps } from "react-native";
import { cn } from "@/lib/utils";

export interface InputProps extends TextInputProps {
  className?: string;
}

export const Input = React.forwardRef<TextInput, InputProps>(({ className, ...props }, ref) => {
  return <TextInput ref={ref} className={cn("flex min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus:border-ring ui-disabled:opacity-50", className)} {...props} />;
});
Input.displayName = "Input";
`;
}
