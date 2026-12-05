import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { fmtKg, fmtNumber, fmtPercent, fmtTonnes } from '@/lib/format'
import type { Trail } from '@/lib/trail'
import { cn } from '@/lib/utils'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts up once, the first time the number scrolls into view. */
function useCountUp(target: number, enabled: boolean) {
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(enabled && !reducedMotion() ? 0 : target)
  const done = useRef(!enabled || reducedMotion())
  useEffect(() => {
    if (done.current) {
      setShown(target)
      return
    }
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      io.disconnect()
      done.current = true
      const start = performance.now()
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / 250)
        setShown(target * (1 - (1 - p) ** 3))
        if (p < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [target])
  return { ref, shown }
}

/**
 * Every emissions figure on screen goes through this component. It carries the value, the unit
 * and the trail; hover, tap or keyboard focus opens the working: quantity x factor = result (source).
 */
export function CitedNumber({
  kg: rawKg, trail, unit = 't', marker, animate = false, links = true, className, label, divisor,
}: {
  kg: number
  trail: Trail
  unit?: 't' | 'kg'
  marker?: number
  animate?: boolean
  links?: boolean
  className?: string
  label?: string
  divisor?: { by: number; label: string } // intensity figures: the total divided by employees or revenue
}) {
  const kg = divisor ? rawKg / divisor.by : rawKg
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const [open, setOpen] = useState(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const { ref, shown } = useCountUp(kg, animate)
  const lang = i18n.language
  const display = unit === 't' ? fmtTonnes(shown, lang) : fmtKg(shown, lang)
  const unitLabel = unit === 't' ? t('units.tCO2e') : t('units.kgCO2e')
  const hover = (v: boolean) => {
    window.clearTimeout(closeTimer.current)
    if (v) setOpen(true)
    else closeTimer.current = window.setTimeout(() => setOpen(false), 150)
  }
  const totalQ = trail.quality.measured + trail.quality.calculated + trail.quality.estimated

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn('group inline-flex cursor-help items-baseline rounded-sm text-left tabular-nums decoration-ochre/60 underline-offset-4 hover:underline', className)}
          onPointerEnter={(e) => e.pointerType === 'mouse' && hover(true)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && hover(false)}
          onFocus={() => setOpen(true)}
        >
          {/* The name comes from the content, so what is read out matches what is shown (WCAG 2.5.3). */}
          {label && <span className="sr-only">{label}: </span>}
          <span ref={ref} aria-hidden="true">{display}</span>
          <span className="sr-only">{unit === 't' ? fmtTonnes(kg, lang) : fmtKg(kg, lang)}</span>
          <span className="ml-1 text-[0.45em] font-sans font-medium text-muted-foreground">{unitLabel}</span>
          <sup className="fn-marker ml-0.5" aria-hidden="true">{marker ?? '*'}</sup>
          <span className="sr-only">. {t('cited.open')}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto text-sm"
        onPointerEnter={() => hover(true)}
        onPointerLeave={() => hover(false)}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <p className="font-serif text-lg">{t('cited.working')}</p>
        {trail.parts.length === 0 ? (
          <p className="mt-2 text-muted-foreground">{t('cited.noData')}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {trail.parts.slice(0, 6).map((p) => (
              <li key={p.factorId + (p.note ?? '')} className="border-t border-rule pt-2 first:border-0 first:pt-0">
                <span className="tabular-nums">
                  {fmtNumber(p.quantity, lang, 2)} {t(`units.${p.unit}`)} × {fmtNumber(p.value, lang, 6)} {t('units.kgPer', { unit: t(`units.${p.unit}`) })} ={' '}
                  <strong>{fmtKg(p.kg, lang)} {t('units.kgCO2e')}</strong>
                </span>
                <span className="block text-xs text-muted-foreground">
                  ({p.source}, {p.year}, {t('cited.version', { v: p.version })})
                  {p.note && <> · {t(`notes.${p.note}`)}</>}
                  {p.isSample && <strong className="text-destructive"> · {t('cited.sample')}</strong>}
                  {links && (
                    <>
                      {' '}
                      <Link className="underline" to={`/${lng}/app/factors?id=${encodeURIComponent(p.factorId)}`}>
                        {t('cited.factor')}
                      </Link>
                    </>
                  )}
                </span>
              </li>
            ))}
            {trail.parts.length > 6 && <li className="text-xs text-muted-foreground">{t('cited.more', { count: trail.parts.length - 6 })}</li>}
          </ul>
        )}
        {divisor && (
          <p className="mt-2 border-t border-rule pt-2 tabular-nums">
            {fmtKg(rawKg, lang)} {t("units.kgCO2e")} ÷ {fmtNumber(divisor.by, lang, 2)} {divisor.label} = <strong>{unit === "t" ? fmtTonnes(kg, lang) : fmtKg(kg, lang)} {unitLabel}</strong>
          </p>
        )}
        <p className="mt-3 border-t border-rule pt-2 text-xs text-muted-foreground">
          {t('cited.records', { count: trail.activityIds.length })}
          {totalQ > 0 && (
            <>
              {' · '}
              {t('quality.measured')} {fmtPercent(trail.quality.measured / totalQ, lang)}, {t('quality.calculated')}{' '}
              {fmtPercent(trail.quality.calculated / totalQ, lang)}, {t('quality.estimated')} {fmtPercent(trail.quality.estimated / totalQ, lang)}
            </>
          )}
          {links && trail.activityIds.length > 0 && (
            <>
              {' '}
              <Link className="underline" to={`/${lng}/app/data?ids=${trail.activityIds.slice(0, 200).join(',')}`}>
                {t('cited.seeRecords')}
              </Link>
            </>
          )}
        </p>
      </PopoverContent>
    </Popover>
  )
}
