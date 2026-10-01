/** Renders a canonical UTF-8 policy body verbatim. Do not rewrite paragraphs. */
export function CanonicalLegalBody({ body }: { body: string }) {
  return (
    <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-muted">
      {body}
    </pre>
  );
}
