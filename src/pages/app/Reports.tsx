import { Copy, Link2, Loader2, Printer } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState, Field, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { LANG_NAMES, LANGS, type Lang } from '@/i18n'
import { fmtDate } from '@/lib/format'
import { yearsWithData } from '@/lib/insight'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'
import { buildReport, SECTIONS, type Section } from '@/report/build'
import { ReportView } from '@/report/ReportView'

interface LinkRow {
  id: string
  token: string
  expires_at: string
  revoked_at: string | null
  created_at: string
  reports: { year: number; language: Lang } | null
}

const shareUrl = (l: LinkRow) => `${location.origin}/${l.reports?.language ?? 'en'}/r/${l.token}`

export function Reports() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const { org, sites, activities, rows, factors, target, actions, can } = useOrg()
  const years = useMemo(() => {
    const ys = yearsWithData(rows)
    return ys.length ? ys : [org?.reporting_year ?? new Date().getFullYear()]
  }, [rows, org])
  const [year, setYear] = useState(() => (org && years.includes(org.reporting_year) ? org.reporting_year : years[0]))
  const [language, setLanguage] = useState<Lang>(i18n.language as Lang)
  const [sections, setSections] = useState<Section[]>([...SECTIONS])
  const [days, setDays] = useState('30')
  const [links, setLinks] = useState<LinkRow[]>([])
  const [busy, setBusy] = useState(false)

  const snapshot = useMemo(
    () => (org ? buildReport({ org, sites, activities, rows, factors, target, actions, year, language, sections }) : null),
    [org, sites, activities, rows, factors, target, actions, year, language, sections],
  )

  const loadLinks = useCallback(async () => {
    if (!org) return
    const { data } = await supabase.from('share_links').select('id, token, expires_at, revoked_at, created_at, reports(year, language)').eq('organisation_id', org.id).order('created_at', { ascending: false })
    setLinks((data as unknown as LinkRow[]) ?? [])
  }, [org])
  useEffect(() => {
    void loadLinks()
  }, [loadLinks])

  const copy = async (url: string) => {
    await navigator.clipboard.writeText(url)
    toast.success(t('app.reports.copied'))
  }

  // Freezing: the snapshot is stored once; the link only ever shows that stored copy.
  const share = async () => {
    if (!org || !snapshot) return
    setBusy(true)
    const { data: report, error } = await supabase.from('reports').insert({ organisation_id: org.id, year, language, snapshot }).select('id').single()
    const expires = new Date(Date.now() + Number(days) * 86_400_000).toISOString()
    const { data: link, error: e2 } = error ? { data: null, error } : await supabase.from('share_links').insert({ organisation_id: org.id, report_id: report.id, expires_at: expires }).select('id, token, expires_at, revoked_at, created_at, reports(year, language)').single()
    setBusy(false)
    if (e2 || !link) return toast.error(t('errors.save'))
    await loadLinks()
    await copy(shareUrl(link as unknown as LinkRow))
  }

  const revoke = async (l: LinkRow) => {
    const { error } = await supabase.from('share_links').update({ revoked_at: new Date().toISOString() }).eq('id', l.id)
    if (error) return toast.error(t('errors.save'))
    toast.success(t('app.reports.revoked'))
    await loadLinks()
  }

  const status = (l: LinkRow) => (l.revoked_at ? 'revoked' : new Date(l.expires_at) < new Date() ? 'expired' : 'active')

  return (
    <div className="space-y-10">
      <div className="no-print space-y-8">
        <PageHeader
          title={t('app.reports.title')}
          intro={t('app.reports.intro')}
          actions={<Button variant="outline" className="min-h-11 md:min-h-9" onClick={() => window.print()}><Printer aria-hidden="true" /> {t('app.reports.print')}</Button>}
        />
        {rows.length === 0 ? (
          <EmptyState title={t('app.reports.emptyTitle')} body={t('app.reports.emptyBody')} action={can('editor') ? { label: t('app.addBill'), to: `/${lng}/app/data/new` } : undefined} />
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            <Field id="r-year" label={t('app.reports.year')}>
              <NativeSelect id="r-year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </NativeSelect>
            </Field>
            <Field id="r-lang" label={t('app.reports.language')} hint={t('app.reports.languageHint')}>
              <NativeSelect id="r-lang" value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
                {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}
              </NativeSelect>
            </Field>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t('app.reports.sections')}</legend>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                {SECTIONS.map((s) => (
                  <div key={s} className="flex min-h-8 items-center gap-2">
                    <Checkbox id={`sec-${s}`} checked={sections.includes(s)} onCheckedChange={(v) => setSections((xs) => (v ? [...xs, s] : xs.filter((x) => x !== s)))} />
                    <Label htmlFor={`sec-${s}`} className="font-normal">{t(`app.reports.section.${s}`)}</Label>
                  </div>
                ))}
              </div>
            </fieldset>
          </div>
        )}
      </div>

      {rows.length > 0 && snapshot && (
        <div className="-mx-4 overflow-x-auto bg-secondary/60 py-6 md:-mx-8 print:m-0 print:bg-transparent print:p-0">
          <p className="no-print mb-3 px-4 text-center text-xs text-muted-foreground md:px-8">{t('app.reports.previewNote')}</p>
          <ReportView snapshot={snapshot} />
        </div>
      )}

      {rows.length > 0 && (
        <section aria-labelledby="links" className="no-print space-y-4">
          <h2 id="links" className="text-3xl">{t('app.reports.links')}</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{t('app.reports.linksIntro')}</p>
          {can('owner') && (
            <div className="flex flex-wrap items-end gap-3">
              <Field id="r-days" label={t('app.reports.expires')}>
                <NativeSelect id="r-days" value={days} onChange={(e) => setDays(e.target.value)} className="w-40">
                  {['7', '30', '90'].map((d) => <option key={d} value={d}>{t('app.reports.days', { count: Number(d) })}</option>)}
                </NativeSelect>
              </Field>
              <Button className="min-h-11 md:min-h-9" onClick={share} disabled={busy} aria-busy={busy}>
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Link2 aria-hidden="true" />}
                {t('app.reports.share')}
              </Button>
            </div>
          )}
          {links.length > 0 && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('app.reports.created')}</TableHead>
                    <TableHead>{t('app.reports.year')}</TableHead>
                    <TableHead>{t('app.reports.language')}</TableHead>
                    <TableHead>{t('app.reports.expiresOn')}</TableHead>
                    <TableHead>{t('app.reports.status')}</TableHead>
                    <TableHead><span className="sr-only">{t('app.reports.linkActions')}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {links.map((l) => {
                    const st = status(l)
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="whitespace-nowrap">{fmtDate(l.created_at, i18n.language)}</TableCell>
                        <TableCell>{l.reports?.year}</TableCell>
                        <TableCell>{l.reports ? LANG_NAMES[l.reports.language] : '—'}</TableCell>
                        <TableCell className="whitespace-nowrap">{fmtDate(l.expires_at, i18n.language)}</TableCell>
                        <TableCell><Badge variant={st === 'active' ? 'default' : 'outline'}>{t(`app.reports.statuses.${st}`)}</Badge></TableCell>
                        <TableCell className="space-x-1 whitespace-nowrap text-right">
                          {st === 'active' && (
                            <>
                              <Button variant="ghost" size="sm" className="min-h-11 md:min-h-8" onClick={() => copy(shareUrl(l))}><Copy aria-hidden="true" /> {t('app.reports.copy')}</Button>
                              {can('owner') && <Button variant="ghost" size="sm" className="min-h-11 text-destructive md:min-h-8" onClick={() => revoke(l)}>{t('app.reports.revoke')}</Button>}
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
