import { Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { EmptyState, Notice, PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Result } from '@/engine'
import { resultsFor } from '@/lib/activity'
import { fmtDate, fmtKg, fmtPercent } from '@/lib/format'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'

/** Results flagged after a factor changed: shows before and after, then applies the new figures. */
export function Recalculate() {
  const { t, i18n } = useTranslation()
  const { activities, results, sites, factors, conversions, reload, can } = useOrg()
  const lang = i18n.language
  const [busy, setBusy] = useState(false)

  const changes = useMemo(() => {
    const staleIds = new Set(results.filter((r) => r.stale).map((r) => r.activity_id))
    return activities
      .filter((a) => staleIds.has(a.id))
      .map((a) => {
        const before = results.filter((r) => r.activity_id === a.id)
        const country = sites.find((s) => s.id === a.site_id)?.country ?? 'GB'
        let after: Result[] | null = null
        try {
          after = resultsFor(a, country, factors, conversions)
        } catch {
          after = null
        }
        const pick = (rs: { method: Result['method']; kg_co2e: number; factor_id: string }[] | null) => rs?.find((r) => r.method !== 'market')
        return { activity: a, before: pick(before), after: pick(after), afterAll: after }
      })
  }, [activities, results, sites, factors, conversions])

  const apply = async () => {
    setBusy(true)
    try {
      for (const c of changes) {
        if (!c.afterAll) continue
        const { error } = await supabase.rpc('replace_results', { p_activity: c.activity.id, p_results: c.afterAll })
        if (error) throw error
      }
      toast.success(t('app.recalc.applied', { count: changes.length }))
      await reload()
    } catch {
      toast.error(t('errors.save'))
    } finally {
      setBusy(false)
    }
  }

  const totalBefore = changes.reduce((s, c) => s + (c.before?.kg_co2e ?? 0), 0)
  const totalAfter = changes.reduce((s, c) => s + (c.after?.kg_co2e ?? 0), 0)

  return (
    <div>
      <PageHeader title={t('app.recalc.title')} intro={t('app.recalc.intro')} />
      {changes.length === 0 ? (
        <div className="mt-8"><EmptyState title={t('app.recalc.emptyTitle')} body={t('app.recalc.emptyBody')} /></div>
      ) : (
        <>
          <p className="mt-6 text-sm">
            {t('app.recalc.summary', { count: changes.length, before: fmtKg(totalBefore, lang), after: fmtKg(totalAfter, lang) })}{' '}
            {totalBefore > 0 && <strong>({fmtPercent((totalAfter - totalBefore) / totalBefore, lang, 1)})</strong>}
          </p>
          <div className="mt-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('app.data.period')}</TableHead>
                  <TableHead>{t('app.entry.category')}</TableHead>
                  <TableHead className="text-right">{t('app.recalc.before')}</TableHead>
                  <TableHead className="text-right">{t('app.recalc.after')}</TableHead>
                  <TableHead>{t('app.recalc.factor')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {changes.map((c) => (
                  <TableRow key={c.activity.id}>
                    <TableCell className="whitespace-nowrap">{fmtDate(c.activity.period_start, lang)}</TableCell>
                    <TableCell>{t(`categories.${c.activity.category}`)}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.before ? fmtKg(c.before.kg_co2e, lang) : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.after ? fmtKg(c.after.kg_co2e, lang) : t('app.entry.noFactor')}</TableCell>
                    <TableCell className="font-mono text-xs">{c.before?.factor_id} → {c.after?.factor_id ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {can('editor') ? (
            <Button className="mt-6 min-h-11" onClick={apply} disabled={busy} aria-busy={busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t('app.recalc.apply', { count: changes.length })}
            </Button>
          ) : (
            <Notice className="mt-6">{t('app.readOnly')}</Notice>
          )}
          <p className="mt-3 text-xs text-muted-foreground">{t('app.recalc.snapshots')}</p>
        </>
      )}
    </div>
  )
}
