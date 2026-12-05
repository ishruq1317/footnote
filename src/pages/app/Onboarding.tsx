import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { describedBy, Field, Notice, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CURRENCIES, sortedCountries } from '@/lib/countries'
import { parseLocaleNumber } from '@/lib/format'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'

const thisYear = new Date().getFullYear()

export function Onboarding() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const { reload, selectOrg } = useOrg()
  const countries = sortedCountries(i18n.language)
  const [form, setForm] = useState({
    name: '', country: 'DE', employees: '', revenue: '', currency: 'EUR', reportingYear: String(thisYear), baseYear: String(thisYear - 1),
  })
  const [sites, setSites] = useState([{ name: '', country: 'DE' }])
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const year = z.coerce.number().int().min(2000).max(2100)
  const schema = z.object({
    name: z.string().trim().min(1, t('validation.required')).max(200),
    employees: z.number().int().min(0).nullable(),
    revenue: z.number().min(0).nullable(),
    reportingYear: year,
    baseYear: year,
  })
  const parsed = () => ({
    name: form.name,
    employees: form.employees ? parseLocaleNumber(form.employees, i18n.language) : null,
    revenue: form.revenue ? parseLocaleNumber(form.revenue, i18n.language) : null,
    reportingYear: form.reportingYear,
    baseYear: form.baseYear,
  })
  const check = (field?: string) => {
    const r = schema.safeParse(parsed())
    const errs: Record<string, string | undefined> = {}
    if (!r.success) for (const issue of r.error.issues) errs[String(issue.path[0])] = issue.path[0] === 'name' ? t('validation.required') : t('validation.number')
    sites.forEach((s, i) => {
      if (!s.name.trim()) errs[`site-${i}`] = t('validation.required')
    })
    setErrors((e) => (field ? { ...e, [field]: errs[field] } : errs))
    return { ok: Object.keys(errs).length === 0, data: r.success ? r.data : null }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const { ok, data } = check()
    if (!ok || !data) return
    setBusy(true)
    const { data: id, error } = await supabase.rpc('create_organisation', {
      p_name: data.name,
      p_country: form.country,
      p_employees: data.employees,
      p_revenue: data.revenue,
      p_currency: form.currency,
      p_reporting_year: data.reportingYear,
      p_base_year: data.baseYear,
      p_sites: sites.map((s) => ({ name: s.name.trim(), country: s.country })),
    })
    setBusy(false)
    if (error) return setFormError(t('errors.save'))
    selectOrg(id as string)
    await reload()
    navigate(`/${lng}/app`, { replace: true })
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div className="max-w-2xl">
      <PageHeader title={t('app.onboarding.title')} intro={t('app.onboarding.intro')} />
      <form onSubmit={submit} noValidate className="mt-8 space-y-8">
        {formError && <Notice tone="warning">{formError}</Notice>}
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-serif text-2xl">{t('app.onboarding.company')}</legend>
          <Field id="name" label={t('app.onboarding.name')} error={errors.name} className="sm:col-span-2">
            <Input id="name" className="h-11 md:h-9" value={form.name} onChange={set('name')} onBlur={() => check('name')} aria-invalid={!!errors.name} aria-describedby={describedBy('name', errors.name)} autoComplete="organization" />
          </Field>
          <Field id="country" label={t('app.onboarding.country')}>
            <NativeSelect id="country" value={form.country} onChange={set('country')}>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field id="employees" label={t('app.onboarding.employees')} error={errors.employees}>
            <Input id="employees" inputMode="numeric" className="h-11 md:h-9" value={form.employees} onChange={set('employees')} onBlur={() => check('employees')} aria-invalid={!!errors.employees} aria-describedby={describedBy('employees', errors.employees)} />
          </Field>
          <Field id="revenue" label={t('app.onboarding.revenue')} hint={t('app.onboarding.revenueHint')} error={errors.revenue}>
            <Input id="revenue" inputMode="decimal" className="h-11 md:h-9" value={form.revenue} onChange={set('revenue')} onBlur={() => check('revenue')} aria-invalid={!!errors.revenue} aria-describedby={describedBy('revenue', errors.revenue, true)} />
          </Field>
          <Field id="currency" label={t('app.onboarding.currency')}>
            <NativeSelect id="currency" value={form.currency} onChange={set('currency')}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field id="reportingYear" label={t('app.onboarding.reportingYear')} error={errors.reportingYear}>
            <Input id="reportingYear" inputMode="numeric" className="h-11 md:h-9" value={form.reportingYear} onChange={set('reportingYear')} onBlur={() => check('reportingYear')} aria-invalid={!!errors.reportingYear} />
          </Field>
          <Field id="baseYear" label={t('app.onboarding.baseYear')} hint={t('app.onboarding.baseYearHint')} error={errors.baseYear}>
            <Input id="baseYear" inputMode="numeric" className="h-11 md:h-9" value={form.baseYear} onChange={set('baseYear')} onBlur={() => check('baseYear')} aria-invalid={!!errors.baseYear} aria-describedby={describedBy('baseYear', errors.baseYear, true)} />
          </Field>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-3 font-serif text-2xl">{t('app.onboarding.sites')}</legend>
          <p className="text-sm text-muted-foreground">{t('app.onboarding.sitesHint')}</p>
          {sites.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] items-end gap-3 sm:grid-cols-[1fr_12rem_auto]">
              <Field id={`site-${i}`} label={t('app.onboarding.siteName', { n: i + 1 })} error={errors[`site-${i}`]}>
                <Input id={`site-${i}`} className="h-11 md:h-9" value={s.name} onChange={(e) => setSites((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-invalid={!!errors[`site-${i}`]} />
              </Field>
              <Field id={`site-country-${i}`} label={t('app.onboarding.siteCountry')} className="col-span-1 row-start-2 sm:row-start-auto">
                <NativeSelect id={`site-country-${i}`} value={s.country} onChange={(e) => setSites((all) => all.map((x, j) => (j === i ? { ...x, country: e.target.value } : x)))}>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Button type="button" variant="ghost" size="icon" className="size-11 md:size-9" disabled={sites.length === 1} onClick={() => setSites((all) => all.filter((_, j) => j !== i))} aria-label={t('app.onboarding.removeSite', { name: s.name || i + 1 })}>
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" className="min-h-11 md:min-h-9" onClick={() => setSites((all) => [...all, { name: '', country: form.country }])}>
            <Plus aria-hidden="true" /> {t('app.onboarding.addSite')}
          </Button>
        </fieldset>

        <Button type="submit" className="min-h-11" disabled={busy} aria-busy={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('app.onboarding.submit')}
        </Button>
      </form>
    </div>
  )
}
