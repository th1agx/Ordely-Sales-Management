import type { ComponentPropsWithRef } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'danger';
export type ButtonSize = 'md' | 'sm' | 'icon';

const variants: Record<ButtonVariant, string> = {
  primary: 'rim-accent bg-accent text-on-accent font-semibold hover:bg-accent-hover',
  secondary:
    'border border-border-strong rim bg-surface text-text font-medium hover:bg-surface-subtle',
  ghost: 'text-text-muted font-medium hover:bg-surface-subtle hover:text-text',
  destructive: 'bg-danger text-on-danger font-semibold hover:brightness-95',
  /** Ação destrutiva secundária, que ainda pede confirmação. */
  danger: 'text-danger font-medium hover:bg-danger/10',
};

const sizes: Record<ButtonSize, string> = {
  md: 'h-11 px-5 text-[15px] md:h-10 md:text-[14px]',
  sm: 'h-11 px-3.5 text-[14px] md:h-8 md:text-[13px]',
  icon: 'h-11 w-11 md:h-10 md:w-10',
};

/** A mesma aparência para links que se comportam como botão. */
export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: ButtonSize = 'md',
  className = '',
) {
  return `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full transition-colors disabled:pointer-events-none disabled:opacity-40 ${variants[variant]} ${sizes[size]} ${className}`;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ComponentPropsWithRef<'button'> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}
