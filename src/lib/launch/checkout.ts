const STRIPE_CHECKOUT_HOSTS = new Set(["buy.stripe.com", "checkout.stripe.com"]);

/**
 * A public checkout CTA is enabled only for a valid Stripe-hosted HTTPS URL.
 * Missing or invalid configuration fails closed to the manual reservation path.
 */
export function resolveProofSprintCheckoutHref(
  value = process.env.PROOF_SPRINT_CHECKOUT_URL,
): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !STRIPE_CHECKOUT_HOSTS.has(url.hostname)) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

