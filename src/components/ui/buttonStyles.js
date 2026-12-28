import { cn } from '@/lib/utils'

// Colours come from the theme tokens in index.css; focus comes from the global :focus-visible rule.
const BUTTON_VARIANTS = {
  primary: 'bg-primary text-on-primary shadow-xs hover:bg-primary-hover',
  secondary: 'border border-border bg-surface text-fg-muted shadow-xs hover:bg-surface-muted hover:text-fg',
  soft: 'bg-primary-soft text-primary-hover hover:bg-blue-100',
  ghost: 'text-fg-muted hover:bg-slate-100 hover:text-fg',
  danger: 'bg-danger text-on-primary shadow-xs hover:bg-danger-hover',
  success: 'bg-success text-on-primary shadow-xs hover:bg-success-hover',
}
// Taller on touch screens so managers on phones can hit them.
const BUTTON_SIZES = {
  sm: 'h-8 px-2.5 text-xs gap-1.5 pointer-coarse:h-10',
  md: 'h-9 px-3.5 text-[14px] gap-2 pointer-coarse:h-11',
  lg: 'h-10 px-4 text-sm gap-2 pointer-coarse:h-12',
}

/** The kit Button's look, for a <Link> or <label>: <Link className={buttonClass({ variant: 'secondary' })}>. */
export function buttonClass({ variant = 'primary', size = 'md', className } = {}) {
  return cn(
    'inline-flex items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55',
    BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className
  )
}
