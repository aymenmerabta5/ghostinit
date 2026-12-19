export function invoiceExampleContent(): string {
  return `import type { InvoiceData } from "../templates/invoice";

const issuedAt = new Date();
const dueDate = new Date(issuedAt.getTime() + 14 * 24 * 60 * 60 * 1000);

export const exampleInvoiceData: InvoiceData = {
  invoiceNumber: "INV-2026-014",
  issuedAt,
  dueDate,
  from: { name: "Acme Studio", email: "billing@acme.example", address: "12 Rue des Dattes, Algiers 16000, Algeria" },
  to: { name: "Northwind Trading", email: "accounts@northwind.example", address: "48 Harbour Road, Oran 31000, Algeria" },
  items: [
    { description: "Design system setup", quantity: 1, unitPrice: 1200 },
    { description: "Development retainer", quantity: 2, unitPrice: 2500 },
    { description: "Accessibility review", quantity: 4, unitPrice: 180 },
  ],
  currency: "USD",
  notes: "Payment is due within 14 days. Please reference the invoice number with your transfer.",
  verificationCode: "INTX-AB12-CD34",
};
`;
}

export function certificateExampleContent(): string {
  return `import type { CertificateData } from "../templates/certificate";

const issuedAt = new Date();

export const exampleCertificateData: CertificateData = {
  recipientName: "Aymen Benali",
  recipientEmail: "aymen@example.com",
  issuerName: "GhostInit Academy",
  reason: "has successfully completed the Advanced PDF Generation course.",
  issuedAt,
  validUntil: new Date(issuedAt.getTime() + 365 * 24 * 60 * 60 * 1000),
  verificationCode: "INTX-EF56-GH78",
};
`;
}

export function agreementExampleContent(): string {
  return `import type { AgreementData } from "../templates/agreement";

const effectiveDate = new Date();

export const exampleAgreementData: AgreementData = {
  title: "Service Agreement",
  subtitle: "Acme Studio",
  parties: [
    { name: "Acme Studio", email: "legal@acme.example", phone: "+213 21 00 00 00", address: "12 Rue des Dattes, Algiers", roleLabel: "Provider", color: "#3155D9" },
    { name: "Northwind Trading", email: "client@northwind.example", address: "48 Harbour Road, Oran", roleLabel: "Client", color: "#7D8CE8" },
  ],
  effectiveDate,
  expiryDate: new Date(effectiveDate.getTime() + 365 * 24 * 60 * 60 * 1000),
  terms: [
    "Provider delivers the services described in each accepted statement of work.",
    "Client pays each invoice within 14 days of issue.",
    "Either party may end this agreement with 30 days written notice.",
  ],
  notes: "This is sample content for the generated PDF workspace. Replace it with your own agreement.",
  verificationCode: "INTX-JK90-LM12",
};
`;
}
