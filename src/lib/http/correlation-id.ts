const CORRELATION_HEADER = "x-correlation-id";
const CORRELATION_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function readOrCreateCorrelationId(
  headers?: Headers | { get(name: string): string | null },
): string {
  const presented = headers?.get(CORRELATION_HEADER)?.trim() ?? "";
  if (CORRELATION_RE.test(presented)) return presented;
  return globalThis.crypto.randomUUID();
}

export function correlationHeaderName(): string {
  return CORRELATION_HEADER;
}
