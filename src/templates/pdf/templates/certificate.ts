export function certificateTemplateContent(): string {
  return `import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer";
import { type BorderStyleKey, borderComponents } from "../borders";
import { normalizePdfLocale, pdfLocaleTag, pdfMessage, pdfRowDirection, pdfTextAlign, pdfTextDirection } from "../lib/locale";
import { documentInk, PrismRule } from "../lib/visuals";

const styles = StyleSheet.create({
  page: { fontFamily: "DejaVu Sans", fontSize: 10, backgroundColor: documentInk.paper, color: documentInk.ink, padding: 0 },
  sheet: { flex: 1 },
  header: { alignItems: "center" },
  logo: { width: 48, height: 48, objectFit: "contain", marginBottom: 10 },
  title: { fontFamily: "DejaVu Serif Bold", fontSize: 27, letterSpacing: 1.2, color: documentInk.ink },
  arabicDisplay: { fontFamily: "DejaVu Sans", letterSpacing: 0, textTransform: "none" },
  issuer: { fontSize: 8.5, letterSpacing: 1.8, textTransform: "uppercase", color: documentInk.muted, marginTop: 8 },
  prism: { marginTop: 12 },
  body: { alignItems: "center", textAlign: "center", paddingHorizontal: 56, marginTop: 26 },
  certify: { fontSize: 8.5, color: documentInk.muted, letterSpacing: 1.2, textTransform: "uppercase" },
  recipient: { fontFamily: "DejaVu Sans Bold", fontSize: 30, color: documentInk.ink, marginTop: 10, marginBottom: 8 },
  reason: { fontSize: 10.5, lineHeight: 1.6, color: documentInk.muted, maxWidth: 420 },
  details: { flexDirection: "row", justifyContent: "center", alignItems: "stretch", marginTop: 22 },
  detail: { paddingHorizontal: 22, minWidth: 0 },
  detailDivider: { width: 1, backgroundColor: documentInk.hairline },
  detailLabel: { fontSize: 6.5, letterSpacing: 1.1, textTransform: "uppercase", color: documentInk.muted, marginBottom: 3 },
  detailValue: { fontFamily: "DejaVu Sans Bold", fontSize: 9.5, color: documentInk.ink },
  email: { fontSize: 8, color: documentInk.muted, marginTop: 10 },
  signature: { alignItems: "center", marginTop: 28 },
  signatureLine: { width: 180, borderTopWidth: 1, borderTopColor: documentInk.ink, paddingTop: 5, fontSize: 8, color: documentInk.muted, textAlign: "center" },
  bottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto", paddingTop: 14, borderTopWidth: 1, borderTopColor: documentInk.hairline },
  issueDate: { fontSize: 7, color: documentInk.faint, letterSpacing: 0.4 },
  verification: { flexDirection: "row", alignItems: "center", gap: 8 },
  qr: { width: 40, height: 40 },
  verificationText: { alignItems: "flex-start" },
  code: { fontFamily: "DejaVu Sans Bold", fontSize: 8, letterSpacing: 0.8 },
  verify: { fontSize: 6.5, color: documentInk.muted, marginTop: 2 },
});

export interface CertificateData {
  recipientName: string;
  recipientEmail?: string;
  title?: string;
  issuerName: string;
  issuerLogoUrl?: string;
  reason: string;
  issuedAt?: Date;
  validUntil?: Date | null;
  verificationCode?: string;
  qrCodeDataUrl?: string;
}

export function CertificateTemplate({ data, locale = "en", borderStyle = "classic", verificationCode = data.verificationCode, qrCodeDataUrl = data.qrCodeDataUrl }: { data: CertificateData; locale?: string; borderStyle?: BorderStyleKey; verificationCode?: string; qrCodeDataUrl?: string }) {
  const resolvedLocale = normalizePdfLocale(locale);
  const message = (key: Parameters<typeof pdfMessage>[1]) => pdfMessage(resolvedLocale, key);
  const formatDate = (d: Date) => d.toLocaleDateString(pdfLocaleTag(resolvedLocale), { year: "numeric", month: "long", day: "numeric" });
  const Border = borderComponents[borderStyle] ?? borderComponents.classic;
  const title = data.title ?? message("certificate");
  const issuedLabel = message("issuedOn");
  const rtl = resolvedLocale === "ar";
  const rowDirection = pdfRowDirection(resolvedLocale);
  return (
    <Document>
      <Page size="A4" orientation="landscape" style={[styles.page, { textAlign: pdfTextAlign(resolvedLocale) }]}>
        <Border>
          <View style={styles.sheet}>
            <View style={styles.header}>
              {data.issuerLogoUrl ? <Image src={data.issuerLogoUrl} style={styles.logo} /> : null}
              <Text style={[styles.title, rtl ? styles.arabicDisplay : {}]}>{title}</Text>
              <Text style={[styles.issuer, rtl ? styles.arabicDisplay : {}]}>{data.issuerName}</Text>
              <View style={styles.prism}><PrismRule width={72} align="center" /></View>
            </View>
            <View style={styles.body}>
              <Text style={styles.certify}>{message("certifiesThat")}</Text>
              <Text style={[styles.recipient, rtl ? styles.arabicDisplay : {}]}>{data.recipientName}</Text>
              <Text style={styles.reason}>{data.reason}</Text>
              <View style={[styles.details, { flexDirection: rowDirection }]}>
                <View style={styles.detail}>
                  <Text style={styles.detailLabel}>{issuedLabel}</Text>
                  <Text style={[styles.detailValue, { direction: pdfTextDirection(resolvedLocale) }]}>{formatDate(data.issuedAt ?? new Date())}</Text>
                </View>
                {data.validUntil ? <>
                  <View style={styles.detailDivider} />
                  <View style={styles.detail}>
                    <Text style={styles.detailLabel}>{message("validUntil")}</Text>
                    <Text style={[styles.detailValue, { direction: pdfTextDirection(resolvedLocale) }]}>{formatDate(data.validUntil)}</Text>
                  </View>
                </> : null}
              </View>
              {data.recipientEmail ? <Text style={styles.email}>{data.recipientEmail}</Text> : null}
            </View>
            <View style={styles.signature}><Text style={styles.signatureLine}>{message("signature")}</Text></View>
            <View style={[styles.bottom, { flexDirection: rowDirection }]}>
              <Text style={[styles.issueDate, { direction: pdfTextDirection(resolvedLocale) }]}>{issuedLabel} {formatDate(data.issuedAt ?? new Date())}</Text>
              {verificationCode ? <View style={[styles.verification, { flexDirection: rowDirection }]}>
                {qrCodeDataUrl ? <Image style={styles.qr} src={qrCodeDataUrl} /> : null}
                <View style={styles.verificationText}>
                  <Text style={styles.code}>{verificationCode}</Text>
                  <Text style={styles.verify}>{message("verify")}</Text>
                </View>
              </View> : null}
            </View>
          </View>
        </Border>
      </Page>
    </Document>
  );
}
`;
}
