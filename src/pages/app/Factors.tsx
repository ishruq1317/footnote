import { ExternalLink, Loader2, Plus } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { describedBy, Field, Notice, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CATEGORIES, CATEGORY_KEYS, latestVersions, type Category } from '@/engine'
import { countryName, sortedCountries } from '@/lib/countries'
import { fmtDate, fmtNumber, parseLocaleNumber } from '@/lib/format'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'
import type { StoredFactor } from '@/lib/types'

function OverrideForm({ base, onDone }: { base?: StoredFactor; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const { org, reload } = useOrg()
  const lang = i18n.language
  const [f, setF] = useState({
    category: (base?.category ?? 'electricity') as Category,
    region: base?.region ?? org?.country ?? 'DE',
    year: String(base?.year ?? org?.reporting_year ?? new Date().getFullYear()),
    unit: base?.unit ?? 'kWh',
    method: base?.method ?? 'market',
    value: '',
    source: '',
    url: '',
    notes: '',
  })
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'category' ? { unit: CATEGORIES[e.target.value as Category].units[0] } : {}) }))
  const value = parseLocaleNumber(f.value, lang)
  const check = () => {
    const errs = {
      value: value === null || value < 0 ? t('validation.number') : undefined,
      source: f.source.trim() ? undefined : t('app.factors.sourceRequired'),
      year: /^\d{4}$/.test(f.year) ? undefined : t('validation.number'),
    }
    setErrors(errs)
    return !errs.value && !errs.source && !errs.year
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!check() || !org) return
    setBusy(true)
    const { error } = await supabase.rpc('save_factor_override', {
      p_org: org.id,
      p_factor_key: base?.organisation_id ? base.factor_key : null,
      p_category: f.category,
      p_region: f.region,
      p_year: Number(f.year),
      p_unit: f.unit,
      p_method: f.category === 'electricity' ? f.method : null,
      p_value: value,
      p_source_name: f.source.trim(),
      p_source_url: f.url.trim() || null,
      p_notes: f.notes.trim() || null,
    })
    setBusy(false)
    if (error) return toast.error(t('errors.save'))
    toast.success(t('app.factors.saved'))
    await reload()
    onDone()
  }
  const locked = !!base?.organisation_id
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field id="o-category" label={t('app.entry.category')}>
        <NativeSelect id="o-category" value={f.category} onChange={set('category')} disabled={locked}>
          {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
        </NativeSelect>
      </Field>
      <Field id="o-region" label={t('app.factors.region')}>
        <NativeSelect id="o-region" value={f.region} onChange={set('region')} disabled={locked}>
          {sortedCountries(lang).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </NativeSelect>
      </Field>
      <Field id="o-year" label={t('app.factors.year')} error={errors.year}>
        <Input id="o-year" inputMode="numeric" className="h-11 md:h-9" value={f.year} onChange={set('year')} aria-invalid={!!errors.year} />
      </Field>
      <Field id="o-unit" label={t('app.entry.unit')}>
        <NativeSelect id="o-unit" value={f.unit} onChange={set('unit')} disabled={locked}>
          {CATEGORIES[f.category].units.map((u) => <option key={u} value={u}>{t(`units.${u}`)}</option>)}
        </NativeSelect>
      </Field>
      {f.category === 'electricity' && (
        <Field id="o-method" label={t('app.factors.method')} hint={t('app.factors.methodHint')} className="sm:col-span-2">
          <NativeSelect id="o-method" value={f.method} onChange={set('method')} disabled={locked}>
            <option value="market">{t('methods.market')}</option>
            <option value="location">{t('methods.location')}</option>
          </NativeSelect>
        </Field>
      )}
      <Field id="o-value" label={t('app.factors.value', { unit: t(`units.${f.unit}`) })} error={errors.value}>
        <Input id="o-value" inputMode="decimal" className="h-11 md:h-9" value={f.value} onChange={set('value')} onBlur={check} aria-invalid={!!errors.value} aria-describedby={describedBy('o-value', errors.value)} />
      </Field>
      <Field id="o-source" label={t('app.factors.source')} error={errors.source} hint={t('app.factors.sourceHint')}>
        <Input id="o-source" className="h-11 md:h-9" value={f.source} onChange={set('source')} onBlur={check} aria-invalid={!!errors.source} aria-describedby={describedBy('o-source', errors.source, true)} />
      </Field>
      <Field id="o-url" label={t('app.factors.url')} className="sm:col-span-2">
        <Input id="o-url" type="url" className="h-11 md:h-9" value={f.url} onChange={set('url')} />
      </Field>
      <Field id="o-notes" label={t('app.entry.notes')} className="sm:col-span-2">
        <Input id="o-notes" className="h-11 md:h-9" value={f.notes} onChange={set('notes')} />
      </Field>
      <Button type="submit" className="min-h-11 sm:col-span-2" disabled={busy} aria-busy={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
        {locked ? t('app.factors.saveVersion') : t('app.factors.saveOverride')}
      </Button>
    </form>
  )
}

export function Factors() {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { factors, results, can } = useOrg()
  const lang = i18n.language
  const [category, setCategory] = useState('')
  const [region, setRegion] = useState('')
  const [year, setYear] = useState('')
  const [allVersions, setAllVersions] = useState(false)
  const [open, setOpen] = useState(false)
  const selected = factors.find((f) => f.id === params.get('id'))

  const used = useMemo(() => new Set(results.map((r) => r.factor_id)), [results])
  const regions = useMemo(() => [...new Set(factors.map((f) => f.region))].sort(), [factors])
  const years = useMemo(() => [...new Set(factors.map((f) => f.year))].sort().reverse(), [factors])
  const rows = useMemo(
    () =>
      (allVersions ? factors : latestVersions(factors) as StoredFactor[])
        .filter((f) => (!category || f.category === category) && (!region || f.region === region) && (!year || String(f.year) === year))
        .sort((a, b) => Number(!!b.organisation_id) - Number(!!a.organisation_id) || a.category.localeCompare(b.category) || a.region.localeCompare(b.region) || b.year - a.year || b.version - a.version),
    [factors, allVersions, category, region, year],
  )
  const history = selected ? factors.filter((f) => f.factor_key === selected.factor_key).sort((a, b) => b.version - a.version) : []

  return (
    <div>
      <PageHeader
        title={t('app.factors.title')}
        intro={t('app.factors.intro')}
        actions={
          can('owner') && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button className="min-h-11 md:min-h-9"><Plus aria-hidden="true" /> {t('app.factors.addOverride')}</Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>{t('app.factors.addOverride')}</DialogTitle>
                  <DialogDescription>{t('app.factors.overrideIntro')}</DialogDescription>
                </DialogHeader>
                <OverrideForm onDone={() => setOpen(false)} />
              </DialogContent>
            </Dialog>
          )
        }
      />

      {selected && (
        <section aria-labelledby="factor-detail" className="mt-6 border border-rule bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="factor-detail" className="text-2xl">
                {t(`categories.${selected.category}`)} · {countryName(selected.region, lang)} · {selected.year}
              </h2>
              <p className="mt-1 font-mono text-xs text-muted-foreground">{selected.id}</p>
            </div>
            <Button variant="ghost" className="min-h-11 md:min-h-9" onClick={() => setParams({})}>{t('common.close')}</Button>
          </div>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">{t('app.factors.valueShort')}</dt><dd className="tabular-nums">{fmtNumber(selected.kg_co2e_per_unit, lang, 6)} {t('units.kgPer', { unit: t(`units.${selected.unit}`) })}</dd></div>
            <div><dt className="text-muted-foreground">{t('app.factors.source')}</dt><dd>{selected.source_name}{selected.source_url && <> <a className="inline-flex items-center gap-1 underline" href={selected.source_url} target="_blank" rel="noreferrer">{t('app.factors.open')} <ExternalLink className="size-3" aria-hidden="true" /></a></>}</dd></div>
            {selected.source_ref && <div><dt className="text-muted-foreground">{t('app.factors.ref')}</dt><dd className="text-xs">{selected.source_ref}</dd></div>}
            <div><dt className="text-muted-foreground">{t('app.factors.licence')}</dt><dd className="text-xs">{selected.licence ?? t('app.factors.companyOwn')}</dd></div>
            <div><dt className="text-muted-foreground">{t('app.factors.retrieved')}</dt><dd>{selected.retrieved_on ? fmtDate(selected.retrieved_on, lang) : '—'}</dd></div>
            {selected.method && <div><dt className="text-muted-foreground">{t('app.factors.method')}</dt><dd>{t(`methods.${selected.method}`)}</dd></div>}
            {selected.notes && <div className="sm:col-span-2"><dt className="text-muted-foreground">{t('app.entry.notes')}</dt><dd>{selected.notes}</dd></div>}
          </dl>
          <h3 className="mt-5 font-serif text-xl">{t('app.factors.versions')}</h3>
          <ul className="mt-2 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-x-4 border-t border-rule py-1.5 tabular-nums">
                <span>{t('cited.version', { v: h.version })}</span>
                <span>{fmtNumber(h.kg_co2e_per_unit, lang, 6)}</span>
                <span className="text-muted-foreground">{fmtDate(h.created_at, lang)}</span>
              </li>
            ))}
          </ul>
          {selected.organisation_id && can('owner') && (
            <div className="mt-5 border-t border-rule pt-4">
              <h3 className="font-serif text-xl">{t('app.factors.newVersion')}</h3>
              <p className="mb-3 text-sm text-muted-foreground">{t('app.factors.newVersionHint')}</p>
              <OverrideForm base={selected} onDone={() => setParams({})} />
            </div>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-4" role="group" aria-label={t('app.data.filters')}>
        <label className="text-xs text-muted-foreground">
          {t('app.entry.category')}
          <NativeSelect className="mt-1" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('common.all')}</option>
            {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
          </NativeSelect>
        </label>
        <label className="text-xs text-muted-foreground">
          {t('app.factors.region')}
          <NativeSelect className="mt-1" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">{t('common.all')}</option>
            {regions.map((r) => <option key={r} value={r}>{countryName(r, lang)}</option>)}
          </NativeSelect>
        </label>
        <label className="text-xs text-muted-foreground">
          {t('app.factors.year')}
          <NativeSelect className="mt-1" value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">{t('common.all')}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </NativeSelect>
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <Checkbox checked={allVersions} onCheckedChange={(v) => setAllVersions(v === true)} className="size-5" />
          {t('app.factors.allVersions')}
        </label>
      </div>
      <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">{t('app.factors.count', { count: rows.length })}</p>
      {rows.length === 0 ? (
        <Notice className="mt-2">{t('app.factors.none')}</Notice>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('app.entry.category')}</TableHead>
                <TableHead>{t('app.factors.region')}</TableHead>
                <TableHead>{t('app.factors.year')}</TableHead>
                <TableHead className="text-right">{t('app.factors.valueShort')}</TableHead>
                <TableHead>{t('app.factors.source')}</TableHead>
                <TableHead>{t('app.factors.versionShort')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((f) => (
                <TableRow key={f.id} data-state={f.id === selected?.id ? 'selected' : undefined}>
                  <TableCell>
                    <button type="button" className="cursor-pointer text-left underline-offset-4 hover:underline" onClick={() => setParams({ id: f.id })}>
                      {t(`categories.${f.category}`)}
                    </button>
                    {f.organisation_id && <Badge variant="outline" className="ml-2">{t('app.factors.yours')}</Badge>}
                    {f.is_sample && <Badge variant="destructive" className="ml-2">SAMPLE – not for reporting</Badge>}
                    {used.has(f.id) && <span className="sr-only"> {t('app.factors.inUse')}</span>}
                  </TableCell>
                  <TableCell>{countryName(f.region, lang)}</TableCell>
                  <TableCell className="tabular-nums">{f.year}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">
                    {fmtNumber(f.kg_co2e_per_unit, lang, 6)} <span className="text-xs text-muted-foreground">/{t(`units.${f.unit}`)}{f.method && ` · ${t(`methods.${f.method}`)}`}</span>
                  </TableCell>
                  <TableCell className="max-w-72 truncate text-xs" title={f.source_name}>{f.source_name}</TableCell>
                  <TableCell className="tabular-nums">v{f.version}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
