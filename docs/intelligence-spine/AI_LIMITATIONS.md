# AI interpretation — limitations and safety

1. Deterministic Graph / Momentum / Autopilot remain authoritative.
2. AI output must validate against `stakeholderBriefSchema`.
3. Briefs must cite internal `evidenceEventIds` only — unknown IDs are rejected.
4. Unsupported certainty language (`guaranteed`, medical diagnosis claims, scholarship certainty) is rejected.
5. Report free text is treated as untrusted: PII redaction + prompt-injection filters before any model call.
6. Minimize PII sent to external models — send event ids, types, sanitized summaries only.
7. If AI is unavailable or invalid, deterministic briefs are used (`generator: "deterministic"`).
8. Briefs carry `evidenceVersion` so stale interpretations can be detected.
9. Disclaimers always state: not medical, legal, compliance, scholarship, recruiting, or financial guarantees.

Optional env: `AI_INTERPRETER_URL` may point at an external explainer; Houze still validates schema locally. Prefer existing `AI_PROVIDER` / Workers AI paths when wiring live explanation.
