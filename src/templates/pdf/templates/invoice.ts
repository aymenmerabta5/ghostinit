export function invoiceTemplateContent(): string {
  return `import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer";
import { normalizePdfLocale, pdfLocaleTag, pdfMessage, pdfRowDirection, pdfTextAlign, pdfTextDirection } from "../lib/locale";
import { documentInk, PrismRule } from "../lib/visuals";

const styles = StyleSheet.create({
  page: { fontFamily: "DejaVu Sans", fontSize: 9, lineHeight: 1.45, paddingHorizontal: 40, paddingTop: 36, paddingBottom: 58, backgroundColor: documentInk.paper, color: documentInk.ink },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 24, paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: documentInk.ink },
  sender: { width: "58%", minWidth: 0, flexShrink: 1 },
  documentMeta: { width: "34%", minWidth: 0, flexShrink: 1 },
  brand: { fontFamily: "DejaVu Sans Bold", fontSize: 15, letterSpacing: 0.2, color: documentInk.ink },
  senderLine: { fontSize: 7.5, color: documentInk.muted, marginTop: 2 },
  title: { fontFamily: "DejaVu Sans Bold", fontSize: 21, letterSpacing: 2.4, textTransform: "uppercase", color: documentInk.ink },
  arabicDisplay: { fontFamily: "DejaVu Sans", letterSpacing: 0, textTransform: "none" },
  metaLine: { fontSize: 8, color: documentInk.muted, marginTop: 3 },
  ruleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14, marginBottom: 18 },
  hairline: { flex: 1, height: 1, backgroundColor: documentInk.hairline },
  band: { flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: documentInk.hairline, marginBottom: 20 },
  bandColumn: { flex: 1, minWidth: 0 },
  bandColumnNarrow: { width: "22%", minWidth: 0 },
  label: { fontSize: 6.5, letterSpacing: 0.9, textTransform: "uppercase", color: documentInk.muted, marginBottom: 3 },
  value: { fontFamily: "DejaVu Sans Bold", fontSize: 9, color: documentInk.ink },
  valueText: { fontSize: 8, color: documentInk.muted, marginTop: 1 },
  tableHeader: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: documentInk.ink },
  tableHeaderRow: { flexDirection: "row", flex: 1, paddingBottom: 6 },
  tableHeaderText: { fontSize: 6.5, letterSpacing: 0.9, textTransform: "uppercase", color: documentInk.muted },
  tableRow: { flexDirection: "row", paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: documentInk.hairline },
  cell: { width: "52%", paddingHorizontal: 2, fontSize: 8.5 },
  quantityCell: { width: "10%", paddingHorizontal: 2, fontSize: 8.5, textAlign: "right" },
  priceCell: { width: "18%", paddingHorizontal: 2, fontSize: 8.5, textAlign: "right" },
  amountCell: { width: "20%", paddingHorizontal: 2, fontFamily: "DejaVu Sans Bold", fontSize: 8.5, textAlign: "right" },
  totalRow: { marginTop: 14, flexDirection: "row", justifyContent: "flex-end" },
  totalBox: { minWidth: 168, backgroundColor: documentInk.well, borderRadius: 3, paddingHorizontal: 12, paddingVertical: 10 },
  totalLabel: { fontSize: 6.5, letterSpacing: 0.9, textTransform: "uppercase", color: documentInk.muted },
  totalValue: { fontFamily: "DejaVu Sans Bold", fontSize: 17, color: documentInk.ink, marginTop: 2 },
  notes: { marginTop: 18, maxWidth: "70%" },
  notesText: { fontSize: 8, color: documentInk.muted, marginTop: 3, lineHeight: 1.5 },
  verification: { marginTop: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: documentInk.hairline, flexDirection: "row", alignItems: "center", gap: 10 },
  qr: { width: 42, height: 42 },
  verificationCode: { fontFamily: "DejaVu Sans Bold", fontSize: 9, letterSpacing: 0.6 },
  footer: { position: "absolute", bottom: 22, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", gap: 12, borderTopWidth: 1, borderTopColor: documentInk.hairline, paddingTop: 7, fontSize: 6.5, color: documentInk.faint },
});

export interface InvoiceItem { description: string; quantity: number; unitPrice: number; }

export interface InvoiceData {
  invoiceNumber: string;
  issuedAt: Date;
  dueDate?: Date | null;
  from: { name: string; email?: string; address?: string | null };
  to: { name: string; email?: string; address?: string | null };
  items: InvoiceItem[];
  currency?: string;
  notes?: string | null;
  verificationCode?: string;
  qrCodeDataUrl?: string;
}

function formatDate(d: Date, locale = "en"): string {
  return d.toLocaleDateString(pdfLocaleTag(locale), { year: "numeric", month: "long", day: "numeric" });
}
function formatMoney(amount: number, currency = "USD", locale = "en"): string {
  return new Intl.NumberFormat(pdfLocaleTag(locale), { style: "currency", currency }).format(amount);
}

export function InvoiceTemplate({ data, locale = "en" }: { data: InvoiceData; locale?: string }) {
  const resolvedLocale = normalizePdfLocale(locale);
  const message = (key: Parameters<typeof pdfMessage>[1]) => pdfMessage(resolvedLocale, key);
  const subtotal = data.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const currency = data.currency ?? "USD";
  const rtl = resolvedLocale === "ar";
  const rowDirection = pdfRowDirection(resolvedLocale);
  return (
    <Document>
      <Page size="A4" style={[styles.page, { textAlign: pdfTextAlign(resolvedLocale) }]}>
        <View wrap={false} style={[styles.header, { flexDirection: rowDirection }]}>
          <View style={styles.sender}>
            <Text style={[styles.brand, rtl ? styles.arabicDisplay : {}]}>{data.from.name}</Text>
            {data.from.email ? <Text style={styles.senderLine}>{data.from.email}</Text> : null}
            {data.from.address ? <Text style={styles.senderLine}>{data.from.address}</Text> : null}
          </View>
          <View style={[styles.documentMeta, { alignItems: rtl ? "flex-start" : "flex-end" }]}>
            <Text style={[styles.title, rtl ? styles.arabicDisplay : {}]}>{message("invoice")}</Text>
            <Text style={[styles.metaLine, { direction: pdfTextDirection(resolvedLocale) }]}>#{data.invoiceNumber}</Text>
            <Text style={[styles.metaLine, { direction: pdfTextDirection(resolvedLocale) }]}>{formatDate(data.issuedAt, resolvedLocale)}</Text>
          </View>
        </View>
        <View wrap={false} style={[styles.ruleRow, { flexDirection: rowDirection }]}>
          <PrismRule width={96} />
          <View style={styles.hairline} />
        </View>
        <View wrap={false} style={[styles.band, { flexDirection: rowDirection }]}>
          <View style={styles.bandColumn}>
            <Text style={styles.label}>{message("billTo")}</Text>
            <Text style={styles.value}>{data.to.name}</Text>
            {data.to.email ? <Text style={styles.valueText}>{data.to.email}</Text> : null}
            {data.to.address ? <Text style={styles.valueText}>{data.to.address}</Text> : null}
          </View>
          {data.dueDate ? <View style={styles.bandColumnNarrow}>
            <Text style={styles.label}>{message("dueDate")}</Text>
            <Text style={[styles.value, { direction: pdfTextDirection(resolvedLocale) }]}>{formatDate(data.dueDate, resolvedLocale)}</Text>
          </View> : null}
          <View style={styles.bandColumnNarrow}>
            <Text style={styles.label}>{message("currency")}</Text>
            <Text style={styles.value}>{currency}</Text>
          </View>
        </View>
        <View fixed minPresenceAhead={24} style={styles.tableHeader}>
          <View style={[styles.tableHeaderRow, { flexDirection: rowDirection }]}>
            <Text style={[styles.tableHeaderText, styles.cell]}>{message("description")}</Text>
            <Text style={[styles.tableHeaderText, styles.quantityCell]}>{message("quantity")}</Text>
            <Text style={[styles.tableHeaderText, styles.priceCell]}>{message("unit")}</Text>
            <Text style={[styles.tableHeaderText, styles.amountCell]}>{message("amount")}</Text>
          </View>
        </View>
        {data.items.map((it, idx) => (
          <View key={idx} wrap={false} style={[styles.tableRow, { flexDirection: rowDirection }]}>
            <Text style={styles.cell}>{it.description}</Text>
            <Text style={styles.quantityCell}>{it.quantity}</Text>
            <Text style={styles.priceCell}>{formatMoney(it.unitPrice, currency, resolvedLocale)}</Text>
            <Text style={styles.amountCell}>{formatMoney(it.quantity * it.unitPrice, currency, resolvedLocale)}</Text>
          </View>
        ))}
        <View wrap={false} style={[styles.totalRow, { flexDirection: rowDirection }]}>
          <View style={[styles.totalBox, { alignItems: rtl ? "flex-start" : "flex-end" }]}>
            <Text style={styles.totalLabel}>{message("total")}</Text>
            <Text style={styles.totalValue}>{formatMoney(subtotal, currency, resolvedLocale)}</Text>
          </View>
        </View>
        {data.notes ? <View wrap={false} style={styles.notes}><Text style={styles.label}>{message("notes")}</Text><Text style={styles.notesText}>{data.notes}</Text></View> : null}
        {data.verificationCode || data.qrCodeDataUrl ? <View wrap={false} style={[styles.verification, { flexDirection: rowDirection }]}>
          {data.qrCodeDataUrl ? <Image src={data.qrCodeDataUrl} style={styles.qr} /> : null}
          <View>
            <Text style={styles.label}>{message("verification")}</Text>
            {data.verificationCode ? <Text style={styles.verificationCode}>{data.verificationCode}</Text> : null}
          </View>
        </View> : null}
        <View fixed style={[styles.footer, { flexDirection: rowDirection }]}>
          <Text>{message("generatedWith")}</Text>
          <Text>{data.from.name} — {message("thankYou")}</Text>
        </View>
      </Page>
    </Document>
  );
}
`;
}
