import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** A styled native select: works with the keyboard, screen readers and phones out of the box. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-9 aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  )
}
