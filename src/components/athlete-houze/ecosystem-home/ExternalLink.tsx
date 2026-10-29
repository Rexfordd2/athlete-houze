import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface ExternalLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  /** Data attribute used by link audits and tests. */
  kind: "first-party-app" | "external-platform";
}

/** Opens another site in a new tab without giving it access to this window. */
export function ExternalLink({ href, children, className, kind }: ExternalLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-external-link={kind}
      className={cn("focus-ring", className)}
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="ml-1 inline h-3.5 w-3.5 shrink-0 align-[-2px]"
        aria-hidden
      >
        <path
          d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  );
}
