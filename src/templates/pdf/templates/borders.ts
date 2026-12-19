export function borderClassicContent(): string {
  return `import { StyleSheet, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

const styles = StyleSheet.create({
  outer: { flex: 1, padding: 14 },
  frame: { flex: 1, borderWidth: 1.5, borderColor: "#1B1D22", padding: 5 },
  inner: { flex: 1, borderWidth: 0.5, borderColor: "#1B1D22", padding: 30 },
});

export default function BorderClassic({ children }: { children: ReactNode }) {
  return (
    <View style={styles.outer}>
      <View style={styles.frame}>
        <View style={styles.inner}>{children}</View>
      </View>
    </View>
  );
}
`;
}

export function borderFormalContent(): string {
  return `import { StyleSheet, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

const styles = StyleSheet.create({
  outer: { flex: 1, borderWidth: 0.5, borderColor: "#DADDE3", padding: 8 },
  inner: { flex: 1, borderTopWidth: 2, borderTopColor: "#1B1D22", paddingHorizontal: 30, paddingTop: 26, paddingBottom: 28 },
});

export default function BorderFormal({ children }: { children: ReactNode }) {
  return <View style={styles.outer}><View style={styles.inner}>{children}</View></View>;
}
`;
}

export function borderMinimalContent(): string {
  return `import { View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

export default function BorderMinimal({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, paddingHorizontal: 40, paddingVertical: 36 }}>{children}</View>;
}
`;
}

export function borderModernContent(): string {
  return `import { StyleSheet, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

const styles = StyleSheet.create({
  outer: { flex: 1, padding: 20 },
  frame: { flex: 1, borderWidth: 0.5, borderColor: "#1B1D22", padding: 8 },
  inner: { flex: 1, borderWidth: 0.5, borderColor: "#DADDE3", paddingHorizontal: 30, paddingVertical: 28 },
});

export default function BorderModern({ children }: { children: ReactNode }) {
  return <View style={styles.outer}><View style={styles.frame}><View style={styles.inner}>{children}</View></View></View>;
}
`;
}

export function borderOrnateContent(): string {
  return `import { StyleSheet, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

const styles = StyleSheet.create({
  outer: { flex: 1, padding: 12 },
  frame: { flex: 1, borderWidth: 2, borderColor: "#1B1D22", padding: 3 },
  inner: { flex: 1, borderWidth: 0.5, borderColor: "#1B1D22", borderStyle: "dashed", padding: 28 },
});

export default function BorderOrnate({ children }: { children: ReactNode }) {
  return <View style={styles.outer}><View style={styles.frame}><View style={styles.inner}>{children}</View></View></View>;
}
`;
}

export function borderPremiumContent(): string {
  return `import { StyleSheet, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

const styles = StyleSheet.create({
  outer: { flex: 1, padding: 16 },
  frame: { flex: 1, borderWidth: 0.5, borderColor: "#1B1D22", padding: 4 },
  inner: { flex: 1, borderWidth: 0.5, borderColor: "#DADDE3", padding: 32 },
});

export default function BorderPremium({ children }: { children: ReactNode }) {
  return <View style={styles.outer}><View style={styles.frame}><View style={styles.inner}>{children}</View></View></View>;
}
`;
}

export function bordersIndexContent(): string {
  return `import BorderClassic from "./BorderClassic";
import BorderFormal from "./BorderFormal";
import BorderMinimal from "./BorderMinimal";
import BorderModern from "./BorderModern";
import BorderOrnate from "./BorderOrnate";
import BorderPremium from "./BorderPremium";

export const borderComponents = {
  classic: BorderClassic,
  formal: BorderFormal,
  minimal: BorderMinimal,
  modern: BorderModern,
  ornate: BorderOrnate,
  premium: BorderPremium,
} as const;

export type BorderStyleKey = keyof typeof borderComponents;
`;
}
