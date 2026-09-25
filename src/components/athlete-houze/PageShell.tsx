import { cn } from "@/lib/cn";
import { SystemNav, type SystemNavAudience } from "./SystemNav";

interface PageShellProps {
  label?: string;
  title: string;
  subtitle?: string;
  /** Smaller header padding and title for hero-first pages */
  compactHeader?: boolean;
  /** Hero section carries the headline — hide duplicate page title */
  heroMode?: boolean;
  /**
   * Athlete-safe links by default. Investor, founder, and demo pages opt into
   * their own cross-links so athlete pages never surface them.
   */
  navAudience?: SystemNavAudience;
  children: React.ReactNode;
}

export function PageShell({
  label,
  title,
  subtitle,
  compactHeader = false,
  heroMode = false,
  navAudience = "athlete",
  children,
}: PageShellProps) {
  return (
    <div className="min-h-screen bg-carbon text-white">
      <header className="border-b border-white/10 bg-graphite/80 backdrop-blur-xl">
        <div
          className={cn(
            "mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6",
            compactHeader ? "py-3" : "gap-4 py-4",
          )}
        >
          <div>
            {label ? (
              <p
                className={cn(
                  "font-hud uppercase tracking-[0.25em] text-gold",
                  compactHeader ? "text-[10px]" : "text-xs",
                )}
              >
                {label}
              </p>
            ) : null}
            {heroMode ? (
              <p className="sr-only">{title}</p>
            ) : (
              <h1
                className={cn(
                  "font-display text-white",
                  compactHeader ? "text-xl md:text-2xl" : "text-2xl md:text-3xl",
                )}
              >
                {title}
              </h1>
            )}
            {subtitle && !heroMode ? (
              <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>
            ) : null}
          </div>
          <SystemNav audience={navAudience} />
        </div>
      </header>
      <main
        id="main"
        className={cn(
          "mx-auto max-w-7xl px-4 sm:px-6",
          compactHeader ? "py-4 md:py-5" : "py-8",
        )}
      >
        {children}
      </main>
    </div>
  );
}
