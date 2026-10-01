import { cn } from "@/lib/cn";

interface SectionShellProps {
  id?: string;
  children: React.ReactNode;
  className?: string;
  label?: string;
}

export function SectionShell({ id, children, className, label }: SectionShellProps) {
  return (
    <section id={id} className={cn("relative px-4 py-24 md:px-8 lg:px-16", className)}>
      {label && (
        <div className="mb-8 flex items-center gap-4">
          <span className="font-hud text-xs tracking-[0.3em] text-gold uppercase">
            {label}
          </span>
          <div className="h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent" />
        </div>
      )}
      {children}
    </section>
  );
}
