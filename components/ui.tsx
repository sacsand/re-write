import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/ui';
import { AlertIcon } from './icons';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

/** 2px stroke at a 2px offset, in ink, per the design system's focus guidance. */
export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  // Both accent tokens invert in dark mode, so one rule covers both themes.
  primary: 'bg-accent text-on-accent hover:opacity-90 active:opacity-80',
  secondary: 'bg-panel text-ink ring-1 ring-line-strong hover:bg-inset',
  ghost: 'text-ink-muted hover:bg-inset hover:text-ink',
  danger: 'bg-danger text-canvas hover:opacity-90 active:opacity-80',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-7 gap-1.5 px-2.5 text-xs',
  md: 'h-9 gap-2 px-3.5 text-sm',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg font-medium tracking-tight transition',
        FOCUS_RING,
        'disabled:pointer-events-none disabled:opacity-40',
        BUTTON_SIZES[size],
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({
  label,
  className,
  ...props
}: ComponentPropsWithRef<'button'> & { label: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition',
        'hover:bg-inset hover:text-ink',
        FOCUS_RING,
        'disabled:pointer-events-none disabled:opacity-40',
        className,
      )}
      {...props}
    />
  );
}

const FIELD_BASE =
  'w-full rounded-lg bg-panel px-3 text-sm tracking-tight text-ink ring-1 ring-line-strong transition placeholder:text-ink-faint focus:ring-2 focus:ring-ink focus:outline-none';

export function TextInput({
  className,
  ...props
}: ComponentPropsWithRef<'input'>) {
  return <input className={cn(FIELD_BASE, 'h-9', className)} {...props} />;
}

export function TextArea({
  className,
  ...props
}: ComponentPropsWithRef<'textarea'>) {
  return (
    <textarea
      className={cn(FIELD_BASE, 'scrollbar-thin resize-none py-2 leading-relaxed', className)}
      {...props}
    />
  );
}

export function Select({
  className,
  ...props
}: ComponentPropsWithRef<'select'>) {
  return <select className={cn(FIELD_BASE, 'h-9 pr-8', className)} {...props} />;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition',
          FOCUS_RING,
          checked ? 'bg-accent' : 'bg-line-strong',
        )}
      >
        <span
          className={cn(
            'size-4 rounded-full shadow-sm transition',
            checked ? 'translate-x-4.5 bg-on-accent' : 'translate-x-0.5 bg-panel',
          )}
        />
      </button>
      <span className="select-none">
        <span className="block text-sm font-medium tracking-tight text-ink">{label}</span>
        {description && <span className="block text-xs text-ink-muted">{description}</span>}
      </span>
    </label>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium tracking-tight text-ink"
      >
        {label}
      </label>
      {children}
      {hint && <p className="text-xs leading-relaxed text-ink-muted">{hint}</p>}
    </div>
  );
}

export function Card({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-panel p-5 shadow-md ring-1 ring-line">
      <header className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-ink">{title}</h2>
          {description && (
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{description}</p>
          )}
        </div>
        {actions}
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function ErrorNote({
  children,
  onDismiss,
}: {
  children: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-xs leading-relaxed whitespace-pre-line text-danger ring-1 ring-danger/25">
      <AlertIcon className="mt-px size-4 shrink-0" />
      <div className="flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={cn('shrink-0 font-medium underline underline-offset-2', FOCUS_RING)}
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className,
      )}
      aria-hidden="true"
    />
  );
}
