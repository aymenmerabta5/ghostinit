export function rnrAlertContent(): string {
  return `import * as React from "react";
import { View } from "react-native";
import { tv, type VariantProps } from "tailwind-variants";
import { cn } from "@/lib/utils";
import { Text } from "./text";

const alertVariants = tv({
  base: "relative flex w-full flex-col gap-1 rounded-xl border border-border/70 bg-card p-4",
  variants: {
    variant: {
      default: "text-card-foreground",
      destructive: "border-destructive/40 bg-destructive/10 text-destructive",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface AlertProps extends React.ComponentProps<typeof View>, VariantProps<typeof alertVariants> {
  className?: string;
}

export function Alert({ className, variant, ...props }: AlertProps): React.JSX.Element {
  return <View className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertTitle({ className, ...props }: React.ComponentProps<typeof Text> & { className?: string }): React.JSX.Element {
  return <Text className={cn("text-sm font-semibold leading-5 tracking-tight", className)} {...props} />;
}

export function AlertDescription({ className, ...props }: React.ComponentProps<typeof Text> & { className?: string }): React.JSX.Element {
  return <Text className={cn("text-sm leading-5 text-muted-foreground", className)} {...props} />;
}

export { alertVariants };
`;
}
