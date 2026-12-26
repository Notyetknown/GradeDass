import { useEffect, useRef, useState } from 'react';

export function GlassActionButton({
  children,
  onAction,
  pendingLabel = 'Generating',
  successLabel = 'Generated',
  size = 'md',
  className = '',
  disabled = false,
  resetKey,
  onError,
}) {
  const [phase, setPhase] = useState('idle');
  const busyRef = useRef(false);
  const actionIdRef = useRef(0);
  const resetTimerRef = useRef(null);
  const previousResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (Object.is(previousResetKeyRef.current, resetKey)) return;
    previousResetKeyRef.current = resetKey;
    actionIdRef.current += 1;
    busyRef.current = false;
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    setPhase('idle');
  }, [resetKey]);

  useEffect(
    () => () => {
      actionIdRef.current += 1;
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    },
    []
  );

  const handleClick = async () => {
    if (disabled || busyRef.current) return;
    const actionId = ++actionIdRef.current;
    busyRef.current = true;
    setPhase('pending');

    try {
      const completed = await onAction();
      if (actionId !== actionIdRef.current) return;
      if (completed === false) {
        setPhase('idle');
        return;
      }
      setPhase('success');
      resetTimerRef.current = window.setTimeout(() => {
        if (actionId === actionIdRef.current) setPhase('idle');
      }, 2200);
    } catch (error) {
      if (actionId === actionIdRef.current) {
        if (onError) onError(error);
        else console.error(error);
        setPhase('idle');
      }
    } finally {
      if (actionId === actionIdRef.current) busyRef.current = false;
    }
  };

  const label =
    phase === 'pending'
      ? pendingLabel
      : phase === 'success'
        ? successLabel
        : children;

  return (
    <button
      type="button"
      className={`glass-action-button glass-action-${size} glass-action-${phase} ${className}`}
      disabled={disabled || phase === 'pending'}
      aria-busy={phase === 'pending'}
      onClick={handleClick}
    >
      {phase === 'pending' && <span className="glass-action-spinner" aria-hidden="true" />}
      <span className="glass-action-label" aria-live="polite">
        {label}
      </span>
      {phase !== 'pending' && (
        <span className="glass-action-arrow" aria-hidden="true">
          →
        </span>
      )}
    </button>
  );
}
