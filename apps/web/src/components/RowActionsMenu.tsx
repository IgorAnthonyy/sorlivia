'use client';

import { MoreHorizontal } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType
} from 'react';
import { createPortal } from 'react-dom';

export interface RowActionItem {
  label: string;
  onClick: () => void;
  icon?: ComponentType<{ className?: string }>;
  variant?: 'default' | 'danger';
  disabled?: boolean;
  dividerBefore?: boolean;
}

interface RowActionsMenuProps {
  items: RowActionItem[];
  ariaLabel?: string;
}

interface MenuPosition {
  top: number;
  left: number;
  openUpwards: boolean;
}

const MENU_WIDTH = 208;
const VIEWPORT_PADDING = 12;

export function RowActionsMenu({ items, ariaLabel = 'Ações' }: RowActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const computePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const estimatedHeight = items.length * 38 + 20;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < estimatedHeight + 16 && rect.top > estimatedHeight + 16;

    const rawLeft = rect.right - MENU_WIDTH;
    const left = Math.max(
      VIEWPORT_PADDING,
      Math.min(rawLeft, window.innerWidth - MENU_WIDTH - VIEWPORT_PADDING)
    );
    const top = openUpwards ? rect.top - 6 : rect.bottom + 6;

    setPosition({ top, left, openUpwards });
  }, [items.length]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handleViewportChange = () => {
      setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open]);

  if (items.length === 0) {
    return null;
  }

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    computePosition();
    setOpen(true);
  };

  return (
    <div className="inline-flex justify-end">
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
        className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition duration-150 ${
          open
            ? 'border-brand-300 bg-brand-50 text-brand-700'
            : 'border-transparent text-slate-500 hover:border-slate-200 hover:bg-slate-100 hover:text-slate-800'
        }`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && position && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{
                position: 'fixed',
                top: position.top,
                left: position.left,
                width: MENU_WIDTH,
                transform: position.openUpwards ? 'translateY(-100%)' : undefined
              }}
              className="z-50 rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-lg ring-1 ring-slate-900/5"
            >
              {items.map((item) => {
                const Icon = item.icon;
                const isDanger = item.variant === 'danger';
                return (
                  <div key={item.label}>
                    {item.dividerBefore ? (
                      <div className="my-1 border-t border-slate-100" role="separator" />
                    ) : null}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false);
                        item.onClick();
                      }}
                      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        isDanger
                          ? 'text-red-700 hover:bg-red-50'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {Icon ? (
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isDanger ? 'text-red-600' : 'text-slate-400'
                          }`}
                        />
                      ) : null}
                      <span className="truncate">{item.label}</span>
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
