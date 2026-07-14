interface SectionHeaderProps {
  label?: string;
  title: string;
  description?: string;
}

export function SectionHeader({ label, title, description }: SectionHeaderProps) {
  return (
    <div className="mb-6">
      {label ? (
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">{label}</p>
      ) : null}
      <h2 className="mt-1 font-display text-2xl text-white">{title}</h2>
      {description ? (
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{description}</p>
      ) : null}
    </div>
  );
}
