export function GlassBadge({ children, className = '' }) {
  return (
    <span className={`glass-badge ${className}`} aria-label={typeof children === 'string' ? children : undefined}>
      <span className="glass-badge-glint" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}
