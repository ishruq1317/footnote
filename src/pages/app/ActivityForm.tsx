import { FileText, Loader2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { describedBy, Field, Notice, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CATEGORIES, CATEGORY_KEYS, NoFactorError, QUALITY, SCOPES, type Category, type Quality, type Result } from '@/engine'
import { activitySchema, EVIDENCE_MAX, EVIDENCE_TYPES, evidenceUrl, resultsFor, saveActivity, uploadEvidence } from '@/lib/activity'
import { sortedCountries } from '@/lib/countries'
import { fmtDate, fmtKg, fmtNumber, parseLocaleNumber } from '@/lib/format'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'
import type { AuditEntry } from '@/lib/types'

function lastMonth() {
  const d = new Date()
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0))
  return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)]
}

function AuditTrail({ recordId }: { recordId: string }) {
  const { t, i18n } = useTranslation()
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  useEffect(() => {
    void supabase
      .from('audit_log')
      .select('*')
      .eq('table_name', 'activity_records')
      .eq('record_id', recordId)
      .order('at', { ascending: false })
      .then(({ data }) => setEntries((data as AuditEntry[]) ?? []))
  }, [recordId])
  const changed = (e: AuditEntry) =>
    e.before && e.after
      ? Object.keys(e.after).filter((k) => !['updated_at'].includes(k) && JSON.stringify(e.before![k]) !== JSON.stringify(e.after![k]))
      : []
  return (
    <section aria-labelledby="audit" className="mt-12">
      <h2 id="audit" className="text-2xl">{t('app.audit.title')}</h2>
      {entries === null ? (
        <p className="mt-2 text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : entries.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{t('app.audit.empty')}</p>
      ) : (
        <ol className="mt-3 space-y-2 text-sm">
          {entries.map((e) => (
            <li key={e.id} className="border-t border-rule pt-2">
              <span className="font-medium">{t(`app.audit.${e.action}`)}</span> · {fmtDate(e.at, i18n.language)} {new Date(e.at).toLocaleTimeString(i18n.language)} ·{' '}
              <span className="text-muted-foreground">{e.actor ? t('app.audit.by', { id: e.actor.slice(0, 8) }) : t('app.audit.system')}</span>
              {changed(e).length > 0 && (
                <ul className="mt-1 text-xs text-muted-foreground">
                  {changed(e).map((k) => (
                    <li key={k}>
                      {k}: <del>{String(e.before![k] ?? '—')}</del> → <ins className="no-underline">{String(e.after![k] ?? '—')}</ins>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function ActivityForm() {
  const { t, i18n } = useTranslation()
  const { lng, id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { org, sites, activities, factors, conversions, reload, can } = useOrg()
  const existing = id ? activities.find((a) => a.id === id) : undefined
  const lang = i18n.language
  const readOnly = !can('editor')
  const [start, end] = lastMonth()
  const initialCategory = (params.get('category') as Category) ?? 'electricity'

  const [form, setForm] = useState(() => ({
    category: existing?.category ?? (CATEGORY_KEYS.includes(initialCategory) ? initialCategory : 'electricity'),
    site_id: existing?.site_id ?? sites[0]?.id ?? '',
    quantity: existing ? fmtNumber(existing.quantity, lang, 6) : '',
    unit: existing?.unit ?? CATEGORIES[CATEGORY_KEYS.includes(initialCategory) ? initialCategory : 'electricity'].units[0],
    period_start: existing?.period_start ?? start,
    period_end: existing?.period_end ?? end,
    quality: (existing?.quality ?? 'measured') as Quality,
    region: existing?.region ?? '',
    notes: existing?.notes ?? '',
  }))
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const site = sites.find((s) => s.id === form.site_id)
  const def = CATEGORIES[form.category]
  const draft = {
    site_id: form.site_id,
    category: form.category,
    quantity: parseLocaleNumber(form.quantity, lang) ?? NaN,
    unit: form.unit,
    period_start: form.period_start,
    period_end: form.period_end,
    quality: form.quality,
    region: form.region || null,
    notes: form.notes.trim() || null,
  }

  // Live preview: the same engine and factors that will be stored.
  const preview = useMemo((): { results: Result[] } | { error: string } | null => {
    if (!site || !Number.isFinite(draft.quantity)) return null
    try {
      return { results: resultsFor(draft, site.country, factors, conversions) }
    } catch (e) {
      return { error: e instanceof NoFactorError ? t('app.entry.noFactor') : t('errors.generic') }
    }
  }, [site, draft.category, draft.quantity, draft.unit, draft.period_start, draft.region, factors, conversions])

  const validate = (field?: string) => {
    const r = activitySchema.safeParse(draft)
    const errs: Record<string, string> = {}
    if (!r.success)
      for (const i of r.error.issues) {
        const k = String(i.path[0])
        errs[k] = k === 'quantity' ? t('validation.quantity') : k === 'period_end' ? t('validation.period') : k === 'region' ? t('validation.region') : t('validation.required')
      }
    if (file && (!EVIDENCE_TYPES.includes(file.type) || file.size > EVIDENCE_MAX)) errs.evidence = t('validation.evidence')
    setErrors((e) => (field ? { ...e, [field]: errs[field] } : errs))
    return r.success && !errs.evidence ? r.data : null
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => {
      const next = { ...f, [k]: e.target.value }
      if (k === 'category') next.unit = CATEGORIES[e.target.value as Category].units[0]
      return next
    })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const data = validate()
    if (!data || !org || !site) return
    if (!preview || 'error' in preview) return setFormError(preview && 'error' in preview ? preview.error : t('errors.generic'))
    setBusy(true)
    setFormError(null)
    try {
      const evidence_path = file ? await uploadEvidence(org.id, file) : (existing?.evidence_path ?? null)
      await saveActivity(org.id, { ...data, id: existing?.id, evidence_path }, preview.results)
      await reload()
      toast.success(existing ? t('app.entry.updated') : t('app.entry.saved'))
      navigate(`/${lng}/app/data`)
    } catch {
      setFormError(t('errors.save'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!existing) return
    const { error } = await supabase.from('activity_records').delete().eq('id', existing.id)
    if (error) return toast.error(t('errors.save'))
    await reload()
    toast.success(t('app.entry.deleted'))
    navigate(`/${lng}/app/data`)
  }

  const openEvidence = async () => {
    if (!existing?.evidence_path) return
    try {
      window.open(await evidenceUrl(existing.evidence_path), '_blank', 'noopener')
    } catch {
      toast.error(t('errors.generic'))
    }
  }

  if (id && !existing) return <Notice tone="warning">{t('app.entry.notFound')}</Notice>
  const countries = sortedCountries(lang)
  const describeName = existing ? `${t(`categories.${existing.category}`)}, ${fmtDate(existing.period_start, lang)}` : ''

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={existing ? t('app.entry.editTitle') : t('app.entry.newTitle')}
        intro={t('app.entry.intro')}
        actions={
          existing && can('editor') ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="min-h-11 md:min-h-9">
                  <Trash2 aria-hidden="true" /> {t('common.delete')}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('app.entry.deleteTitle', { name: describeName })}</AlertDialogTitle>
                  <AlertDialogDescription>{t('app.entry.deleteBody')}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={remove}>{t('app.entry.deleteConfirm', { name: describeName })}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : undefined
        }
      />
      {sites.length === 0 ? (
        <Notice tone="warning" className="mt-6">{t('app.entry.noSites')}</Notice>
      ) : (
        <form onSubmit={submit} noValidate className="mt-8 grid gap-5 sm:grid-cols-2">
          {formError && <Notice tone="warning" className="sm:col-span-2">{formError}</Notice>}
          <fieldset disabled={readOnly} className="contents">
            <Field id="category" label={t('app.entry.category')} className="sm:col-span-2">
              <NativeSelect id="category" value={form.category} onChange={set('category')}>
                {SCOPES.map((s) => (
                  <optgroup key={s} label={t(`scopes.${s}`)}>
                    {CATEGORY_KEYS.filter((c) => CATEGORIES[c].scope === s).map((c) => (
                      <option key={c} value={c}>{t(`categories.${c}`)}</option>
                    ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </Field>
            <Field id="site" label={t('app.entry.site')}>
              <NativeSelect id="site" value={form.site_id} onChange={set('site_id')}>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </NativeSelect>
            </Field>
            {'needsRegion' in def ? (
              <Field id="region" label={t('app.entry.region')} error={errors.region}>
                <NativeSelect id="region" value={form.region} onChange={set('region')} onBlur={() => validate('region')} aria-invalid={!!errors.region} aria-describedby={describedBy('region', errors.region)}>
                  <option value="">{t('app.entry.chooseCountry')}</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </NativeSelect>
              </Field>
            ) : (
              <span className="hidden sm:block" />
            )}
            <Field id="quantity" label={t('app.entry.quantity')} error={errors.quantity} hint={t('app.entry.quantityHint')}>
              <div className="flex gap-2">
                <Input
                  id="quantity"
                  inputMode="decimal"
                  className="h-11 md:h-9"
                  value={form.quantity}
                  onChange={set('quantity')}
                  onBlur={() => validate('quantity')}
                  aria-invalid={!!errors.quantity}
                  aria-describedby={describedBy('quantity', errors.quantity, true)}
                />
                <label htmlFor="unit" className="sr-only">{t('app.entry.unit')}</label>
                <NativeSelect id="unit" className="w-36 shrink-0" value={form.unit} onChange={set('unit')}>
                  {def.units.map((u) => (
                    <option key={u} value={u}>{t(`units.${u}`)}</option>
                  ))}
                </NativeSelect>
              </div>
            </Field>
            <Field id="quality" label={t('app.entry.quality')} hint={t(`quality.hint.${form.quality}`)}>
              <NativeSelect id="quality" value={form.quality} onChange={set('quality')} aria-describedby="quality-hint">
                {QUALITY.map((q) => (
                  <option key={q} value={q}>{t(`quality.${q}`)}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="period_start" label={t('app.entry.from')} error={errors.period_start}>
              <Input id="period_start" type="date" className="h-11 md:h-9" value={form.period_start} onChange={set('period_start')} onBlur={() => validate('period_start')} aria-invalid={!!errors.period_start} />
            </Field>
            <Field id="period_end" label={t('app.entry.to')} error={errors.period_end}>
              <Input id="period_end" type="date" className="h-11 md:h-9" value={form.period_end} onChange={set('period_end')} onBlur={() => validate('period_end')} aria-invalid={!!errors.period_end} aria-describedby={describedBy('period_end', errors.period_end)} />
            </Field>
            <Field id="evidence" label={t('app.entry.evidence')} error={errors.evidence} hint={org?.is_demo ? t('app.entry.evidenceDemo') : t('app.entry.evidenceHint')} className="sm:col-span-2">
              <Input
                id="evidence"
                type="file"
                accept={EVIDENCE_TYPES.join(',')}
                disabled={org?.is_demo}
                className="h-11 md:h-9"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                aria-invalid={!!errors.evidence}
                aria-describedby={describedBy('evidence', errors.evidence, true)}
              />
              {existing?.evidence_path && (
                <Button type="button" variant="link" className="h-auto px-0" onClick={openEvidence}>
                  <FileText aria-hidden="true" /> {t('app.entry.openEvidence')}
                </Button>
              )}
            </Field>
            <Field id="notes" label={t('app.entry.notes')} className="sm:col-span-2">
              <Textarea id="notes" value={form.notes} onChange={set('notes')} maxLength={2000} />
            </Field>
          </fieldset>

          <div className="border-y border-rule py-4 sm:col-span-2" aria-live="polite">
            <p className="text-sm font-medium">{t('app.entry.preview')}</p>
            {!preview ? (
              <p className="mt-1 text-sm text-muted-foreground">{t('app.entry.previewEmpty')}</p>
            ) : 'error' in preview ? (
              <p className="mt-1 text-sm text-destructive">{preview.error}</p>
            ) : (
              <ul className="mt-1 space-y-1 text-sm tabular-nums">
                {preview.results.map((r) => {
                  const f = factors.find((x) => x.id === r.factor_id)
                  return (
                    <li key={r.method ?? 'all'}>
                      {r.method && <span className="text-muted-foreground">{t(`methods.${r.method}`)}: </span>}
                      {fmtNumber(r.quantity, lang, 2)} {t(`units.${r.unit}`)} × {fmtNumber(r.factor_value, lang, 6)} = <strong>{fmtKg(r.kg_co2e, lang)} {t('units.kgCO2e')}</strong>{' '}
                      <span className="text-xs text-muted-foreground">
                        ({f?.source_name}, {f?.year}, {t('cited.version', { v: r.factor_version })}){r.note && ` · ${t(`notes.${r.note}`)}`}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {!readOnly && (
            <div className="flex gap-3 sm:col-span-2">
              <Button type="submit" className="min-h-11" disabled={busy} aria-busy={busy}>
                {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
                {t('common.save')}
              </Button>
              <Button asChild variant="ghost" className="min-h-11">
                <Link to={`/${lng}/app/data`}>{t('common.cancel')}</Link>
              </Button>
            </div>
          )}
        </form>
      )}
      {existing && <AuditTrail recordId={existing.id} />}
    </div>
  )
}
