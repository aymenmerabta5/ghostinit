/**
 * Host-side projection of the domain provider/client-operation table into the
 * Next.js billing panels.
 *
 * The panels render one control per advertised operation. Reading the table
 * here (instead of hardcoding "Chargily has a payment link" or "Stripe has a
 * portal") keeps the emitted UI and the domain promise in agreement: adding or
 * removing an operation changes both the generated screen and its tests.
 */
import { billingProviderSupportsClientOperation } from "../../../../domain/capabilities/billing-provider-operations.js";
import type { BillingProviderName } from "../../../../lib/addons.js";

export interface PanelCapabilities {
  readonly checkout: boolean;
  readonly invoices: boolean;
  readonly portal: boolean;
  readonly paymentLink: boolean;
}

export function panelCapabilities(provider: BillingProviderName): PanelCapabilities {
  return {
    checkout: billingProviderSupportsClientOperation(provider, "billing.checkout.v1"),
    invoices: billingProviderSupportsClientOperation(provider, "billing.invoices.v1"),
    portal: billingProviderSupportsClientOperation(provider, "billing.portal.v1"),
    paymentLink: billingProviderSupportsClientOperation(provider, "billing.payment-link.v1"),
  };
}

/** The invoice list is rendered exactly when the provider's client binding promises it. */
export function panelRendersInvoices(provider: BillingProviderName): boolean {
  return panelCapabilities(provider).invoices;
}
