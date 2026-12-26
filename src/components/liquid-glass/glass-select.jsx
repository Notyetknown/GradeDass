import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

export function GlassSelect({
  label,
  placeholder = 'Choose',
  options = [],
  value,
  onValueChange,
  className = '',
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid = false,
  id,
}) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const optionRefs = useRef([]);
  const generatedId = useId();
  const menuId = `${id || generatedId}-options`;

  const updateMenuPlacement = useCallback((trigger) => {
    const bounds = trigger.getBoundingClientRect();
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const spaceBelow = Math.max(0, viewportHeight - bounds.bottom - 8);
    const spaceAbove = Math.max(0, bounds.top - 8);
    const placement = spaceBelow < 180 && spaceAbove > spaceBelow ? 'above' : 'below';
    const availableSpace = placement === 'above' ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(240, options.length * 36 + 16, availableSpace);
    const height = Math.min(maxHeight, options.length * 36 + 16);
    const left = Math.max(8, Math.min(bounds.left, window.innerWidth - bounds.width - 8));

    setMenuPosition({
      placement,
      left,
      top: placement === 'above' ? Math.max(8, bounds.top - height - 8) : bounds.bottom + 8,
      width: bounds.width,
      maxHeight,
    });
  }, [options.length]);

  useEffect(() => {
    const closeOutside = (event) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, []);

  useEffect(() => {
    if (!open || !triggerRef.current) return undefined;
    const reposition = () => {
      if (triggerRef.current) updateMenuPlacement(triggerRef.current);
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    window.visualViewport?.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('scroll', reposition);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      window.visualViewport?.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('scroll', reposition);
    };
  }, [open, updateMenuPlacement]);

  const selected = options.find((option) => option.value === value);
  const selectedIndex = options.findIndex((option) => option.value === value);

  const focusOption = (index) => {
    const boundedIndex = Math.max(0, Math.min(index, options.length - 1));
    window.requestAnimationFrame(() => optionRefs.current[boundedIndex]?.focus());
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) {
        if (triggerRef.current) updateMenuPlacement(triggerRef.current);
        setOpen(true);
        const initialIndex =
          selectedIndex >= 0
            ? selectedIndex
            : direction > 0
              ? 0
              : options.length - 1;
        focusOption(initialIndex);
        return;
      }

      const focusedIndex = Number(event.target.dataset.optionIndex);
      const currentIndex = Number.isInteger(focusedIndex)
        ? focusedIndex
        : selectedIndex >= 0
          ? selectedIndex
          : direction > 0
            ? -1
            : options.length;
      focusOption(currentIndex + direction);
    } else if (open && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      focusOption(event.key === 'Home' ? 0 : options.length - 1);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={`glass-select ${open ? 'is-open' : ''} ${className}`}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          !menuRef.current?.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      {label && <span className="glass-select-label">{label}</span>}
      <button
        type="button"
        ref={triggerRef}
        id={id}
        className="glass-select-trigger"
        aria-label={ariaLabel || label || placeholder}
        aria-describedby={ariaDescribedBy || undefined}
        aria-invalid={ariaInvalid || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          if (!open) updateMenuPlacement(event.currentTarget);
          setOpen((current) => !current);
        }}
      >
        <span className={selected ? '' : 'is-placeholder'}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown className="glass-select-chevron" aria-hidden="true" />
      </button>
      {open && menuPosition && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          className="glass-select-menu"
          role="listbox"
          onKeyDown={handleKeyDown}
          style={{
            position: 'fixed',
            left: menuPosition.left,
            top: menuPosition.top,
            bottom: 'auto',
            width: menuPosition.width,
            maxHeight: menuPosition.maxHeight,
          }}
        >
          {options.map((option, index) => (
            <button
              type="button"
              role="option"
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              data-option-index={index}
              aria-selected={option.value === value}
              key={option.value}
              className={`glass-select-option${option.value === value ? ' is-selected' : ''}`}
              style={{ '--option-index': index }}
              onClick={() => {
                onValueChange(option.value);
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              <span>{option.label}</span>
              {option.value === value && <span className="glass-select-check">✓</span>}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}
