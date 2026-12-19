import { describe, expect, test } from "bun:test";
import { postgresManualPaymentSchemaContent } from "../../src/templates/billing/manual/schema.js";
import { postgresManualPaymentRepositoryContent } from "../../src/templates/billing/manual/repository.js";

describe("manual payment upload lease", () => {
  test("schema carries a lease column and a reclaim index", () => {
    const schema = postgresManualPaymentSchemaContent();
    expect(schema).toContain('uploadLeaseExpiresAt: timestamp("upload_lease_expires_at"');
    expect(schema).toContain("manual_payments_owner_status_lease_idx");
  });

  test("repository reclaims expired uploads and renews the lease before storage I/O", () => {
    const repository = postgresManualPaymentRepositoryContent("monorepo");
    expect(repository).toContain("RECEIPT_UPLOAD_LEASE_MS");
    expect(repository).toContain("lt(manualPayments.uploadLeaseExpiresAt, now)");
    expect(repository).toContain("abandonedReceiptKeys");
    expect(repository).toContain("await deleteFile(receiptKey");
    const renew = repository.indexOf(
      "uploadLeaseExpiresAt: new Date(Date.now() + RECEIPT_UPLOAD_LEASE_MS)",
    );
    const uploadSignal = repository.lastIndexOf("const signal = AbortSignal.timeout(30_000)");
    expect(renew).toBeGreaterThan(-1);
    expect(uploadSignal).toBeGreaterThan(renew);
  });
});
