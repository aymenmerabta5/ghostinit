export function agreementTemplateContent(): string {
  return `import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer";
import { normalizePdfLocale, pdfLocaleTag, pdfMessage, pdfRowDirection, pdfTextAlign, pdfTextDirection } from "../lib/locale";
import { documentInk, PrismRule } from "../lib/visuals";

const styles = StyleSheet.create({
  page: { fontFamily: "DejaVu Sans", fontSize: 9, lineHeight: 1.45, backgroundColor: documentInk.paper, color: documentInk.ink, paddingHorizontal: 40, paddingTop: 32, paddingBottom: 24 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 20 },
  brandBlock: { flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0, flexShrink: 1 },
  logo: { width: 30, height: 30, objectFit: "contain" },
  subtitle: { fontSize: 6.5, letterSpacing: 1.6, textTransform: "uppercase", color: documentInk.muted },
  title: { fontFamily: "DejaVu Serif Bold", fontSize: 17, color: documentInk.ink, marginTop: 2 },
  arabicDisplay: { fontFamily: "DejaVu Sans", letterSpacing: 0, textTransform: "none" },
  dates: { alignItems: "flex-end" },
  dateLabel: { fontSize: 6.5, letterSpacing: 1, textTransform: "uppercase", color: documentInk.muted },
  dateValue: { fontFamily: "DejaVu Sans Bold", fontSize: 11, marginBottom: 4 },
  prismRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14, marginBottom: 18 },
  hairline: { flex: 1, height: 1, backgroundColor: documentInk.hairline },
  partiesRow: { flexDirection: "row", gap: 14, marginBottom: 18 },
  party: { flex: 1, minWidth: 0, paddingTop: 8, borderTopWidth: 1, borderTopColor: documentInk.ink },
  partyRule: { height: 2, width: 24, marginBottom: 6 },
  partyRole: { fontSize: 6.5, letterSpacing: 1, textTransform: "uppercase", color: documentInk.muted, marginBottom: 4 },
  partyName: { fontFamily: "DejaVu Sans Bold", fontSize: 10, marginBottom: 4 },
  partyLine: { fontSize: 8, color: documentInk.muted, marginBottom: 1 },
  partyLabel: { fontSize: 6.5, textTransform: "uppercase", letterSpacing: 0.8, color: documentInk.faint },
  sectionTitle: { fontSize: 6.5, letterSpacing: 1.1, textTransform: "uppercase", color: documentInk.muted, marginBottom: 6 },
  terms: { marginBottom: 14 },
  term: { flexDirection: "row", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: documentInk.hairline },
  termNumber: { width: 24, fontFamily: "DejaVu Sans Bold", fontSize: 8, color: documentInk.accent },
  termText: { flex: 1, minWidth: 0, fontSize: 8.5, lineHeight: 1.5 },
  notes: { fontSize: 8, color: documentInk.muted, lineHeight: 1.5, marginBottom: 18 },
  signatures: { flexDirection: "row", gap: 28, marginTop: "auto", paddingTop: 10 },
  signature: { flex: 1, minWidth: 0 },
  signatureRole: { fontSize: 6.5, letterSpacing: 0.8, textTransform: "uppercase", color: documentInk.muted, marginBottom: 26 },
  signatureLine: { borderTopWidth: 1, borderTopColor: documentInk.ink, paddingTop: 4 },
  signatureName: { fontSize: 8 },
  signatureMeta: { fontSize: 6.5, color: documentInk.muted },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 20, paddingTop: 8, borderTopWidth: 1, borderTopColor: documentInk.hairline },
  verification: { flexDirection: "row", alignItems: "center", gap: 7 },
  qr: { width: 34, height: 34 },
  code: { fontFamily: "DejaVu Sans Bold", fontSize: 8 },
  url: { fontSize: 6.5, color: documentInk.muted, marginTop: 1 },
  generated: { fontSize: 6.5, color: documentInk.faint },
});

export interface AgreementParty { name: string; email?: string; phone?: string | null; address?: string | null; roleLabel: string; color: string; }

export interface AgreementData {
  title: string;
  subtitle?: string;
  parties: AgreementParty[];
  effectiveDate: Date;
  expiryDate?: Date | null;
  terms?: string[];
  notes?: string | null;
  verificationCode?: string;
  qrCodeDataUrl?: string;
  verificationUrl?: string;
  logoUrl?: string;
}

export function AgreementTemplate({ data, locale = "en" }: { data: AgreementData; locale?: string }) {
  const resolvedLocale = normalizePdfLocale(locale);
  const message = (key: Parameters<typeof pdfMessage>[1]) => pdfMessage(resolvedLocale, key);
  const formatDate = (d: Date) => d.toLocaleDateString(pdfLocaleTag(resolvedLocale), { year: "numeric", month: "long", day: "numeric" });
  const rtl = resolvedLocale === "ar";
  const rowDirection = pdfRowDirection(resolvedLocale);
  return (
    <Document>
      <Page size="A4" style={[styles.page, { textAlign: pdfTextAlign(resolvedLocale) }]}>
        <View wrap={false} style={[styles.header, { flexDirection: rowDirection }]}>
          <View style={[styles.brandBlock, { flexDirection: rowDirection }]}>
            {data.logoUrl ? <Image src={data.logoUrl} style={styles.logo} /> : null}
            <View style={{ minWidth: 0 }}>
              <Text style={[styles.subtitle, rtl ? styles.arabicDisplay : {}]}>{data.subtitle ?? "GhostInit"}</Text>
              <Text style={[styles.title, rtl ? styles.arabicDisplay : {}]}>{data.title}</Text>
            </View>
          </View>
          <View style={[styles.dates, { alignItems: rtl ? "flex-start" : "flex-end" }]}>
            <Text style={styles.dateLabel}>{message("effective")}</Text>
            <Text style={[styles.dateValue, rtl ? styles.arabicDisplay : {}, { direction: pdfTextDirection(resolvedLocale) }]}>{formatDate(data.effectiveDate)}</Text>
            {data.expiryDate ? <>
              <Text style={styles.dateLabel}>{message("expiry")}</Text>
              <Text style={[styles.dateValue, rtl ? styles.arabicDisplay : {}, { direction: pdfTextDirection(resolvedLocale), marginBottom: 0 }]}>{formatDate(data.expiryDate)}</Text>
            </> : null}
          </View>
        </View>
        <View wrap={false} style={[styles.prismRow, { flexDirection: rowDirection }]}>
          <PrismRule width={88} />
          <View style={styles.hairline} />
        </View>
        <View wrap={false} style={[styles.partiesRow, { flexDirection: rowDirection }]}>
          {data.parties.map((p, idx) => (
            <View key={idx} style={styles.party}>
              <View style={[styles.partyRule, { backgroundColor: p.color }]} />
              <Text style={styles.partyRole}>{p.roleLabel}</Text>
              <Text style={styles.partyName}>{p.name}</Text>
              {p.email ? <Text style={styles.partyLine}><Text style={styles.partyLabel}>{message("email")} </Text>{p.email}</Text> : null}
              {p.phone ? <Text style={styles.partyLine}><Text style={styles.partyLabel}>{message("phone")} </Text>{p.phone}</Text> : null}
              {p.address ? <Text style={styles.partyLine}><Text style={styles.partyLabel}>{message("address")} </Text>{p.address}</Text> : null}
            </View>
          ))}
        </View>
        {data.terms && data.terms.length > 0 ? <View wrap={false} style={styles.terms}>
          {data.terms.map((t, i) => <View key={i} style={[styles.term, { flexDirection: rowDirection }]}><Text style={styles.termNumber}>{String(i + 1).padStart(2, "0")}</Text><Text style={styles.termText}>{t}</Text></View>)}
        </View> : null}
        {data.notes ? <View style={styles.notes}><Text style={styles.sectionTitle}>{message("notes")}</Text><Text style={{ fontSize: 8, color: documentInk.muted, lineHeight: 1.5 }}>{data.notes}</Text></View> : null}
        <View wrap={false} style={[styles.signatures, { flexDirection: rowDirection }]}>
          {data.parties.map((p, idx) => (
            <View key={idx} style={styles.signature}>
              <Text style={styles.signatureRole}>{p.roleLabel}</Text>
              <View style={styles.signatureLine}>
                <Text style={styles.signatureName}>{p.name}</Text>
                {p.email ? <Text style={styles.signatureMeta}>{p.email}</Text> : null}
              </View>
            </View>
          ))}
        </View>
        <View wrap={false} style={[styles.footer, { flexDirection: rowDirection }]}>
          <View style={[styles.verification, { flexDirection: rowDirection }]}>
            {data.qrCodeDataUrl ? <Image src={data.qrCodeDataUrl} style={styles.qr} /> : null}
            <View>
              <Text style={styles.code}>{data.verificationCode ?? ""}</Text>
              {data.verificationUrl ? <Text style={styles.url}>{data.verificationUrl}</Text> : null}
            </View>
          </View>
          <Text style={[styles.generated, { direction: pdfTextDirection(resolvedLocale) }]}>{formatDate(new Date())} — GhostInit PDF</Text>
        </View>
      </Page>
    </Document>
  );
}
`;
}
