import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: Array<string | undefined | null | false>) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants: Record<string, string> = {
      primary:
        'bg-violet-600 text-white hover:bg-violet-500 shadow-sm shadow-violet-600/20 disabled:opacity-50',
      secondary:
        'bg-surface-alt hover:opacity-90 border border-subtle disabled:opacity-50',
      outline:
        'border border-subtle bg-transparent hover:bg-surface-alt disabled:opacity-50',
      ghost: 'bg-transparent hover:bg-surface-alt disabled:opacity-50',
      danger: 'bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-50',
    };
    const sizes: Record<string, string> = {
      sm: 'h-8 px-3 text-xs rounded-lg',
      md: 'h-10 px-4 text-sm rounded-xl',
      lg: 'h-11 px-6 text-base rounded-xl',
      icon: 'h-9 w-9 rounded-xl flex items-center justify-center',
    };
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-medium transition-all cursor-pointer disabled:cursor-not-allowed',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'w-full h-10 px-3.5 rounded-xl bg-surface-alt border border-subtle text-sm outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500 transition-all placeholder:text-muted',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export function Card({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'bg-surface border border-subtle rounded-2xl shadow-sm',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  variant = 'default',
  className,
}: {
  children: React.ReactNode;
  variant?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  const styles: Record<string, string> = {
    default: 'bg-surface-alt text-muted border-subtle',
    accent: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    success: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    warning: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    danger: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-full border',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function IdentityAvatar({
  displayName,
  color,
  size = 'md',
}: {
  displayName: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: 'w-7 h-7 text-xs',
    md: 'w-9 h-9 text-sm',
    lg: 'w-11 h-11 text-base',
  };
  const initials = displayName.slice(0, 2).toUpperCase();
  return (
    <div
      className={cn(
        'rounded-full flex items-center justify-center font-bold text-white shrink-0 shadow-sm',
        sizes[size]
      )}
      style={{ backgroundColor: color || '#7c3aed' }}
      title={displayName}
    >
      {initials}
    </div>
  );
}
