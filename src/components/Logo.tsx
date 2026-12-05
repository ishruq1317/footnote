import { cn } from '@/lib/utils'

/** Wordmark: "Footnote" in Instrument Serif with an ochre superscript 1. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('font-serif text-2xl leading-none tracking-tight text-foreground', className)} aria-label="Footnote">
      <span aria-hidden="true">
        Footnote<sup className="ml-px align-super font-sans text-[0.45em] font-semibold text-ochre">1</sup>
      </span>
    </span>
  )
}

/** Mark only: the superscript 1 in a rounded square. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6', className)} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--pine)" />
      <text x="16" y="23" textAnchor="middle" fontFamily="Instrument Sans Variable, sans-serif" fontWeight="600" fontSize="18" fill="#C98A1B">
        1
      </text>
    </svg>
  )
}
