import { Download, FileText, Plus, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { EmptyState, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CATEGORIES, CATEGORY_KEYS, QUALITY } from '@/engine'
import { downloadCsv } from '@/lib/download'
import { SCOPE_BG } from "@/lib/scope"
import { fmtDate, fmtKg, fmtNumber } from '@/lib/format'
import { useOrg } from '@/lib/org'

const PAGE = 50

export function Activities() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { org, activities, results, sites, can } = useOrg()
  const lang = i18n.language
  const ids = params.get('ids')?.split(',').filter(Boolean)
  const [year, setYear] = useState(params.get('year') ?? '')
  const [category, setCategory] = useState('')
  const [siteId, setSiteId] = useState('')
  const [quality, setQuality] = useState('')
  const [page, setPage] = useState(0)

  const years = useMemo(() => [...new Set(activities.map((a) => a.period_start.slice(0, 4)))].sort().reverse(), [activities])
  const siteName = useMemo(() => new Map(sites.map((s) => [s.id, s.name])), [sites])
  const byActivity = useMemo(() => {
    const m = new Map<string, typeof results>()
    for (const r of results) m.set(r.activity_id, [...(m.get(r.activity_id) ?? []), r])
    return m
  }, [results])

  const rows = useMemo(() => {
    const idSet = ids ? new Set(ids) : null
    return activities
      .filter((a) => (!idSet || idSet.has(a.id)) && (!year || a.period_start.startsWith(year)) && (!category || a.category === category) && (!siteId || a.site_id === siteId) && (!quality || a.quality === quality))
      .sort((a, b) => b.period_start.localeCompare(a.period_start) || a.category.localeCompare(b.category))
  }, [activities, ids, year, category, siteId, quality])

  const kgOf = (id: string) => {
    const rs = byActivity.get(id) ?? []
    return (rs.find((r) => r.method === 'location') ?? rs[0])?.kg_co2e
  }

  const exportActivities = () =>
    downloadCsv(`footnote-activities-${org?.name ?? ''}.csv`, rows.map((a) => ({
      id: a.id, site: siteName.get(a.site_id), category: a.category, quantity: a.quantity, unit: a.unit, period_start: a.period_start, period_end: a.period_end, quality: a.quality, region: a.region ?? '', notes: a.notes ?? '',
    })))
  const exportResults = () => {
    const keep = new Set(rows.map((a) => a.id))
    downloadCsv(`footnote-results-${org?.name ?? ''}.csv`, results.filter((r) => keep.has(r.activity_id)).map((r) => ({
      activity_id: r.activity_id, scope: r.scope, method: r.method ?? 'both', quantity: r.quantity, unit: r.unit, factor_id: r.factor_id, factor_version: r.factor_version, kg_co2e_per_unit: r.factor_value, kg_co2e: r.kg_co2e, note: r.note ?? '', stale: r.stale,
    })))
  }

  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const filterChange = (fn: (v: string) => void) => (e: { target: { value: string } }) => {
    fn(e.target.value)
    setPage(0)
  }

  return (
    <div>
      <PageHeader
        title={t('app.data.title')}
        intro={t('app.data.intro')}
        actions={
          <>
            <Button variant="outline" className="min-h-11 md:min-h-9" onClick={exportActivities} disabled={!rows.length}>
              <Download aria-hidden="true" /> {t('app.data.exportActivities')}
            </Button>
            <Button variant="outline" className="min-h-11 md:min-h-9" onClick={exportResults} disabled={!rows.length}>
              <Download aria-hidden="true" /> {t('app.data.exportResults')}
            </Button>
            {can('editor') && (
              <Button asChild variant="outline" className="min-h-11 md:min-h-9">
                <Link to={`/${lng}/app/import`}><Upload aria-hidden="true" /> {t('app.nav.import')}</Link>
              </Button>
            )}
          </>
        }
      />
      {activities.length === 0 ? (
        <div className="mt-8">
          <EmptyState title={t('app.data.emptyTitle')} body={t('app.data.emptyBody')} action={can('editor') ? { label: t('app.addBill'), to: `/${lng}/app/data/new` } : undefined} />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-4" role="group" aria-label={t('app.data.filters')}>
            <label className="text-xs text-muted-foreground">
              {t('app.data.year')}
              <NativeSelect value={year} onChange={filterChange(setYear)} className="mt-1">
                <option value="">{t('common.all')}</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </NativeSelect>
            </label>
            <label className="text-xs text-muted-foreground">
              {t('app.entry.category')}
              <NativeSelect value={category} onChange={filterChange(setCategory)} className="mt-1">
                <option value="">{t('common.all')}</option>
                {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
              </NativeSelect>
            </label>
            <label className="text-xs text-muted-foreground">
              {t('app.entry.site')}
              <NativeSelect value={siteId} onChange={filterChange(setSiteId)} className="mt-1">
                <option value="">{t('common.all')}</option>
                {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </NativeSelect>
            </label>
            <label className="text-xs text-muted-foreground">
              {t('app.entry.quality')}
              <NativeSelect value={quality} onChange={filterChange(setQuality)} className="mt-1">
                <option value="">{t('common.all')}</option>
                {QUALITY.map((q) => <option key={q} value={q}>{t(`quality.${q}`)}</option>)}
              </NativeSelect>
            </label>
          </div>
          {ids && (
            <p className="mt-3 text-sm">
              {t('app.data.filteredByFigure', { count: ids.length })}{' '}
              <button type="button" className="cursor-pointer underline" onClick={() => setParams({})}>{t('app.data.clearFilter')}</button>
            </p>
          )}
          <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">{t('app.data.count', { count: rows.length })}</p>
          {rows.length === 0 ? (
            <div className="mt-4"><EmptyState title={t('app.data.noMatchTitle')} body={t('app.data.noMatchBody')} /></div>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('app.data.period')}</TableHead>
                    <TableHead>{t('app.entry.category')}</TableHead>
                    <TableHead>{t('app.entry.site')}</TableHead>
                    <TableHead className="text-right">{t('app.entry.quantity')}</TableHead>
                    <TableHead>{t('app.entry.quality')}</TableHead>
                    <TableHead className="text-right">{t('units.kgCO2e')}</TableHead>
                    <TableHead><span className="sr-only">{t('app.entry.evidence')}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((a) => {
                    const kg = kgOf(a.id)
                    const stale = byActivity.get(a.id)?.some((r) => r.stale)
                    return (
                      <TableRow key={a.id} className="cursor-pointer" onClick={() => navigate(`/${lng}/app/data/${a.id}`)}>
                        <TableCell className="whitespace-nowrap">
                          <Link to={`/${lng}/app/data/${a.id}`} className="underline-offset-4 hover:underline" onClick={(e) => e.stopPropagation()}>
                            {fmtDate(a.period_start, lang)} – {fmtDate(a.period_end, lang)}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <span className={`mr-2 inline-block size-2 rounded-full ${SCOPE_BG[CATEGORIES[a.category].scope]}`} aria-hidden="true" />
                          {t(`categories.${a.category}`)}
                        </TableCell>
                        <TableCell>{siteName.get(a.site_id)}</TableCell>
                        <TableCell className="text-right">{fmtNumber(a.quantity, lang, 2)} {t(`units.${a.unit}`)}</TableCell>
                        <TableCell>{t(`quality.${a.quality}`)}</TableCell>
                        <TableCell className="text-right">
                          {kg === undefined ? '—' : fmtKg(kg, lang)}
                          {stale && <Badge variant="outline" className="ml-2 border-ochre text-ochre-text">{t('app.data.stale')}</Badge>}
                        </TableCell>
                        <TableCell>{a.evidence_path && <FileText className="size-4 text-muted-foreground" aria-label={t('app.entry.evidence')} />}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {rows.length > PAGE && (
            <div className="mt-4 flex items-center justify-between text-sm">
              <Button variant="ghost" className="min-h-11" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t('common.previous')}</Button>
              <span className="tabular-nums text-muted-foreground">{t('common.pageOf', { n: page + 1, total: Math.ceil(rows.length / PAGE) })}</span>
              <Button variant="ghost" className="min-h-11" disabled={(page + 1) * PAGE >= rows.length} onClick={() => setPage((p) => p + 1)}>{t('common.next')}</Button>
            </div>
          )}
          {can('editor') && (
            <Button asChild className="mt-6 min-h-11 md:hidden">
              <Link to={`/${lng}/app/data/new`}><Plus aria-hidden="true" /> {t('app.addBill')}</Link>
            </Button>
          )}
        </>
      )}
    </div>
  )
}
