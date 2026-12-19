export function visualsContent(): string {
  return `import { StyleSheet, View } from "@react-pdf/renderer";

/**
 * Print-safe ink palette shared by every generated document.
 * The accent is the application primary; the lighter tones keep the
 * prism readable on paper and in grayscale.
 */
export const documentInk = {
  ink: "#1B1D22",
  muted: "#646B76",
  faint: "#9AA1AC",
  hairline: "#DADDE3",
  paper: "#FFFFFF",
  well: "#F5F6F8",
  accent: "#3155D9",
  accentMid: "#7D8CE8",
  accentPale: "#C2CBF3",
} as const;

const styles = StyleSheet.create({
  prism: { flexDirection: "row", gap: 2, height: 2 },
  segment: { height: 2, borderRadius: 1 },
});

/** The one spectral gesture: three weighted bars that survive grayscale print. */
export function PrismRule({ width = 88, align = "start" }: { width?: number; align?: "start" | "center" | "end" }) {
  const alignSelf = align === "start" ? "flex-start" : align === "end" ? "flex-end" : "center";
  return (
    <View style={[styles.prism, { width, alignSelf }]}>
      <View style={[styles.segment, { flex: 3, backgroundColor: documentInk.accent }]} />
      <View style={[styles.segment, { flex: 2, backgroundColor: documentInk.accentMid }]} />
      <View style={[styles.segment, { flex: 1, backgroundColor: documentInk.accentPale }]} />
    </View>
  );
}
`;
}
