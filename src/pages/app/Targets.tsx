import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ChartFrame, TargetChart } from '@/components/charts'
import { EmptyState, Field, Notice, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fmtDate, fmtMoney, fmtPercent, fmtTonnes, parseLocaleNumber } from '@/lib/format'
import { targetView } from '@/lib/insight'
import { useOrg } from '@/lib/org'
import { getPrefs } from '@/lib/prefs'
import { supabase } from '@/lib/supabase'
import type { Action } from '@/lib/types'

function TargetForm() {
  const { t, i18n } = useTranslation()
  const { org, target, reload } = useOrg()
  const [f, setF] = useState({
    base: String(target?.base_year ?? org?.base_year ?? (org?.reporting_year ?? 2026) - 1),
    year: String(target?.target_year ?? 2030),
    pct: target ? String(target.reduction_pct) : '',
    scopes: target?.scopes ?? '1+2',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const pct = parseLocaleNumber(f.pct, i18n.language)
    const base = Number(f.base)
    const year = Number(f.year)
    if (!pct || pct <= 0 || pct > 100 || !(year > base)) return setError(t('app.targets.invalid'))
    setError(null)
    setBusy(true)
    const { error: err } = await supabase.from('targets').upsert({ organisation_id: org!.id, base_year: base, target_year: year, reduction_pct: pct, scopes: f.scopes }, { onConflict: 'organisation_id' })
    setBusy(false)
    if (err) return toast.error(t('errors.save'))
    toast.success(t('app.targets.saved'))
    await reload()
  }
  return (
    <form onSubmit={submit} noValidate className="grid items-end gap-4 sm:grid-cols-5">
      <Field id="t-base" label={t('app.targets.baseYear')}>
        <Input id="t-base" inputMode="numeric" className="h-11 md:h-9" value={f.base} onChange={(e) => setF({ ...f, base: e.target.value })} />
      </Field>
      <Field id="t-year" label={t('app.targets.targetYear')}>
        <Input id="t-year" inputMode="numeric" className="h-11 md:h-9" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} />
      </Field>
      <Field id="t-pct" label={t('app.targets.reduction')} error={error}>
        <div className="flex items-center gap-2">
          <Input id="t-pct" inputMode="decimal" className="h-11 md:h-9" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} aria-invalid={!!error} />
          <span className="text-sm text-muted-foreground">%</span>
        </div>
      </Field>
      <Field id="t-scopes" label={t('app.targets.scopes')}>
        <NativeSelect id="t-scopes" value={f.scopes} onChange={(e) => setF({ ...f, scopes: e.target.value as '1+2' })}>
          <option value="1+2">{t('app.targets.scopes12')}</option>
          <option value="1+2+3">{t('app.targets.scopes123')}</option>
        </NativeSelect>
      </Field>
      <Button type="submit" className="min-h-11 md:min-h-9" disabled={busy} aria-busy={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
        {target ? t('app.targets.update') : t('app.targets.set')}
      </Button>
    </form>
  )
}

function ActionForm({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const { org, reload } = useOrg()
  const [f, setF] = useState({ title: '', saving: '', cost: '', owner: '', due: '', status: 'planned' as Action['status'] })
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const saving = parseLocaleNumber(f.saving, i18n.language)
    const cost = f.cost ? parseLocaleNumber(f.cost, i18n.language) : null
    const errs = { title: f.title.trim() ? undefined : t('validation.required'), saving: saving === null || saving < 0 ? t('validation.number') : undefined, cost: f.cost && (cost === null || cost < 0) ? t('validation.number') : undefined }
    setErrors(errs)
    if (errs.title || errs.saving || errs.cost) return
    const { error } = await supabase.from('actions').insert({ organisation_id: org!.id, title: f.title.trim(), expected_saving_kg: saving! * 1000, cost, owner_name: f.owner.trim() || null, due_date: f.due || null, status: f.status })
    if (error) return toast.error(t('errors.save'))
    await reload()
    onDone()
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 border border-rule p-4 sm:grid-cols-3">
      <Field id="a-title" label={t('app.plan.action')} error={errors.title} className="sm:col-span-3">
        <Input id="a-title" className="h-11 md:h-9" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} onBlur={() => setErrors((x) => ({ ...x, title: f.title.trim() ? undefined : t('validation.required') }))} aria-invalid={!!errors.title} />
      </Field>
      <Field id="a-saving" label={t('app.plan.saving')} error={errors.saving}>
        <div className="flex items-center gap-2">
          <Input id="a-saving" inputMode="decimal" className="h-11 md:h-9" value={f.saving} onChange={(e) => setF({ ...f, saving: e.target.value })} aria-invalid={!!errors.saving} />
          <span className="shrink-0 text-sm text-muted-foreground">{t('units.tCO2ePerYear')}</span>
        </div>
      </Field>
      <Field id="a-cost" label={t('app.plan.cost', { currency: org?.currency })} error={errors.cost}>
        <Input id="a-cost" inputMode="decimal" className="h-11 md:h-9" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} aria-invalid={!!errors.cost} />
      </Field>
      <Field id="a-owner" label={t('app.plan.owner')}>
        <Input id="a-owner" className="h-11 md:h-9" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} />
      </Field>
      <Field id="a-due" label={t('app.plan.due')}>
        <Input id="a-due" type="date" className="h-11 md:h-9" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
      </Field>
      <Field id="a-status" label={t('app.plan.status')}>
        <NativeSelect id="a-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Action['status'] })}>
          {(['planned', 'in_progress', 'done'] as const).map((s) => <option key={s} value={s}>{t(`app.plan.statuses.${s}`)}</option>)}
        </NativeSelect>
      </Field>
      <div className="flex items-end gap-2">
        <Button type="submit" className="min-h-11 md:min-h-9">{t('common.save')}</Button>
        <Button type="button" variant="ghost" className="min-h-11 md:min-h-9" onClick={onDone}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

export function Targets() {
  const { t, i18n } = useTranslation()
  const { org, rows, target, actions, reload, can } = useOrg()
  const lang = i18n.language
  const [adding, setAdding] = useState(false)
  const method = getPrefs().scope2 ?? 'location'
  const view = useMemo(() => (target ? targetView(rows, target, actions, method, new Date().getFullYear()) : null), [rows, target, actions, method])

  const points = useMemo(() => {
    if (!target || !view) return []
    const out: { year: number; path: number; actual?: number; projected?: number }[] = []
    for (let y = target.base_year; y <= target.target_year; y++) {
      const a = view.actual.find((x) => x.year === y)
      out.push({
        year: y,
        path: view.pathAt(y),
        actual: a?.kg,
        projected: view.latest && y === view.latest.year ? view.latest.kg : view.projectedKg !== null && y === target.target_year ? view.projectedKg : undefined,
      })
    }
    return out
  }, [target, view])

  // Undo instead of a confirmation: the action comes back with one click.
  const removeAction = async (a: Action) => {
    const { error } = await supabase.from('actions').delete().eq('id', a.id)
    if (error) return toast.error(t('errors.save'))
    await reload()
    toast(t('app.plan.removed', { title: a.title }), {
      action: {
        label: t('common.undo'),
        onClick: async () => {
          const { id: _id, ...rest } = a
          await supabase.from('actions').insert(rest)
          await reload()
        },
      },
    })
  }
  const setStatus = async (a: Action, status: Action['status']) => {
    const { error } = await supabase.from('actions').update({ status }).eq('id', a.id)
    if (error) return toast.error(t('errors.save'))
    await reload()
  }

  return (
    <div className="space-y-12">
      <PageHeader title={t('app.targets.title')} intro={t('app.targets.intro')} />
      <section aria-labelledby="target" className="space-y-6">
        <h2 id="target" className="text-3xl">{t('app.targets.target')}</h2>
        {can('owner') ? <TargetForm /> : !target && <Notice>{t('app.targets.ownerOnly')}</Notice>}
        {target && view && (
          <>
            <p className="text-lg">
              {t('app.targets.statement', { pct: fmtPercent(target.reduction_pct / 100, lang), base: target.base_year, year: target.target_year, scopes: target.scopes === '1+2' ? t('app.targets.scopes12') : t('app.targets.scopes123') })}{' '}
              {view.onTrack === null ? (
                <span className="text-muted-foreground">{t('app.targets.noData')}</span>
              ) : (
                <strong className={view.onTrack ? 'text-pine' : 'text-destructive'}>
                  {view.onTrack ? '✓ ' : '! '}
                  {view.onTrack ? t('app.targets.onTrack', { year: view.latest!.year }) : t('app.targets.offTrack', { year: view.latest!.year })}
                </strong>
              )}
            </p>
            <p className="text-xs text-muted-foreground">{t('app.targets.disclaimer')}</p>
            <ChartFrame
              title={t('app.targets.chart')}
              summary={t('charts.targetSummary', { base: fmtTonnes(view.baseKg, lang), target: fmtTonnes(view.targetKg, lang), year: target.target_year, projected: view.projectedKg === null ? '—' : fmtTonnes(view.projectedKg, lang) })}
              table={{
                columns: [t('charts.year'), t('charts.targetPath'), t('charts.actual'), t('charts.projected')],
                rows: points.map((p) => [String(p.year), p.path / 1000, p.actual === undefined ? '—' : p.actual / 1000, p.projected === undefined ? '—' : p.projected / 1000]),
              }}
            >
              <TargetChart points={points} />
            </ChartFrame>
          </>
        )}
      </section>

      <section aria-labelledby="plan" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="plan" className="text-3xl">{t('app.plan.title')}</h2>
            {view && <p className="text-sm text-muted-foreground">{t('app.plan.summary', { saving: fmtTonnes(view.plannedSaving, lang) })}</p>}
          </div>
          {can('editor') && !adding && (
            <Button className="min-h-11 md:min-h-9" onClick={() => setAdding(true)}><Plus aria-hidden="true" /> {t('app.plan.add')}</Button>
          )}
        </div>
        {adding && <ActionForm onDone={() => setAdding(false)} />}
        {actions.length === 0 ? (
          <EmptyState title={t('app.plan.emptyTitle')} body={t('app.plan.emptyBody')} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('app.plan.action')}</TableHead>
                  <TableHead className="text-right">{t('app.plan.saving')}</TableHead>
                  <TableHead className="text-right">{t('app.plan.costShort')}</TableHead>
                  <TableHead>{t('app.plan.owner')}</TableHead>
                  <TableHead>{t('app.plan.due')}</TableHead>
                  <TableHead>{t('app.plan.status')}</TableHead>
                  <TableHead><span className="sr-only">{t('common.delete')}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {actions.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="max-w-80 whitespace-normal">{a.title}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtTonnes(a.expected_saving_kg, lang)} t</TableCell>
                    <TableCell className="text-right tabular-nums">{a.cost === null ? '—' : fmtMoney(a.cost, org!.currency, lang)}</TableCell>
                    <TableCell>{a.owner_name ?? '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">{a.due_date ? fmtDate(a.due_date, lang) : '—'}</TableCell>
                    <TableCell>
                      {can('editor') ? (
                        <NativeSelect aria-label={t('app.plan.statusFor', { title: a.title })} className="w-36" value={a.status} onChange={(e) => setStatus(a, e.target.value as Action['status'])}>
                          {(['planned', 'in_progress', 'done'] as const).map((s) => <option key={s} value={s}>{t(`app.plan.statuses.${s}`)}</option>)}
                        </NativeSelect>
                      ) : (
                        t(`app.plan.statuses.${a.status}`)
                      )}
                    </TableCell>
                    <TableCell>
                      {can('editor') && (
                        <Button variant="ghost" size="icon" className="size-11 md:size-8" onClick={() => removeAction(a)} aria-label={t('app.plan.remove', { title: a.title })}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  )
}
