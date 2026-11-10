/**
 * Athlete Houze does not take payment online. The Proof Sprint is paid in
 * person and recorded by an operator, so there is never a public checkout
 * link — whatever PROOF_SPRINT_CHECKOUT_URL is set to. The optional argument
 * is accepted only so existing callers keep compiling.
 */
export function resolveProofSprintCheckoutHref(...ignored: [value?: string | null]): null {
  void ignored;
  return null;
}
