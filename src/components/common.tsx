import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Footnote` : 'Footnote'
  }, [title])
}

export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  useTitle(title)
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
      <div className="max-w-2xl">
        <h1 className="text-4xl">{title}</h1>
        {intro && <p className="mt-2 text-muted-foreground">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

/** Every list has one: says what is missing and what to do next. */
export function EmptyState({ title, body, action }: { title: string; body: string; action?: { label: string; to: string } }) {
  return (
    <div className="border-y border-dashed border-rule py-12 text-center">
      <p className="font-serif text-2xl">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{body}</p>
      {action && (
        <Button asChild className="mt-5 min-h-11">
          <Link to={action.to}>{action.label}</Link>
        </Button>
      )}
    </div>
  )
}

/** Visible label, hint and error text tied to the control for screen readers. */
export function Field({
  id, label, hint, error, children, className,
}: { id: string; label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export const describedBy = (id: string, error?: string | null, hint?: unknown) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warning'; children: ReactNode; className?: string }) {
  return (
    <div
      role={tone === 'warning' ? 'alert' : 'status'}
      className={cn(
        'border-l-2 px-4 py-2 text-sm',
        tone === 'warning' ? 'border-ochre bg-ochre/10 text-foreground' : 'border-pine bg-pine/5 text-foreground',
        className,
      )}
    >
      {children}
    </div>
  )
}
