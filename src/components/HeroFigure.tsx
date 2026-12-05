import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { calculate, type Factor, type Result } from '@/engine'
import { buildTrail, type Trail } from '@/lib/trail'
import { cn } from '@/lib/utils'
import { CitedNumber } from './CitedNumber'

// An example, labelled as one: a small workshop's year of gas and electricity, worked out by the
// real engine with factors from the imported library (loaded lazily to keep the page light).
const EXAMPLE = [
  { category: 'natural_gas', quantity: 48200, unit: 'kWh' },
  { category: 'electricity', quantity: 36500, unit: 'kWh' },
] as const

export function HeroFigure({ className, size = 'text-7xl sm:text-8xl' }: { className?: string; size?: string }) {
  const { t } = useTranslation()
  const [state, setState] = useState<{ kg: number; trail: Trail } | null>(null)
  useEffect(() => {
    void import('../../data/factors.json').then(({ default: lib }) => {
      const factors: Factor[] = (lib as Omit<Factor, 'id' | 'version' | 'organisation_id'>[]).map((f) => ({ ...f, id: f.factor_key + '@1', version: 1, organisation_id: null }))
      const rows = EXAMPLE.map((a, i) => {
        const r: Result = calculate({ ...a, period_start: '2026-01-01', region: 'GB' }, factors, [])[0]
        return { activity_id: `example-${i}`, quality: 'measured' as const, result: r }
      })
      setState({ kg: rows.reduce((s, r) => s + r.result.kg_co2e, 0), trail: buildTrail(rows, new Map(factors.map((f) => [f.id, f]))) })
    })
  }, [])
  return (
    <figure className={cn('space-y-2', className)}>
      <div className={cn('min-h-[1.1em] font-serif leading-none', size)}>
        {state ? <CitedNumber kg={state.kg} trail={state.trail} marker={1} animate links={false} label={t('hero.figureLabel')} /> : <span className="invisible">0</span>}
      </div>
      <figcaption className="max-w-sm text-sm text-muted-foreground">
        <span className="fn-marker mr-1">1</span>
        {t('hero.figureCaption')}
      </figcaption>
    </figure>
  )
}
