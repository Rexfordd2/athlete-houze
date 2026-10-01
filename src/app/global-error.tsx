"use client";

import { useEffect } from "react";

/**
 * Last-resort boundary for errors thrown in the root layout.
 * Must render its own <html>/<body> because the layout itself failed.
 * Styling is inline so it does not depend on the stylesheet loading.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] root render failed", error.digest ?? error.name);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0a0a0a",
          color: "#f5f5f5",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          padding: "2rem",
        }}
      >
        <main role="alert" style={{ maxWidth: "32rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.5rem", marginBottom: "0.75rem" }}>
            Athlete Houze is temporarily unavailable
          </h1>
          <p style={{ color: "#a3a3a3", lineHeight: 1.6 }}>
            We hit an unexpected error loading the site. Your account and saved
            work are unchanged.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1.5rem",
              padding: "0.6rem 1.25rem",
              borderRadius: "0.5rem",
              border: "1px solid #c8a24a",
              background: "transparent",
              color: "#c8a24a",
              fontSize: "0.95rem",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
          {error.digest ? (
            <p style={{ marginTop: "1rem", fontSize: "0.75rem", color: "#737373" }}>
              Reference for support: {error.digest}
            </p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
