import { Download, Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { Field, Notice, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FIELDS, guessMapping, importKey, parseCsv, REQUIRED, TEMPLATE_CSV, validateRows, type Decimal, type Mapping } from '@/import/csv'
import { downloadBlob } from '@/lib/download'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'

export function Import() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const { org, sites, activities, factors, conversions, reload, can } = useOrg()
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ReturnType<typeof parseCsv> | null>(null)
  const [mapping, setMapping] = useState<Mapping>({})
  const [decimal, setDecimal] = useState<Decimal>('auto')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ imported: number; skipped: number } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  const existingKeys = useMemo(() => new Set(activities.map(importKey)), [activities])
  const missing = REQUIRED.filter((f) => !mapping[f])
  const validation = useMemo(
    () => (parsed && missing.length === 0 ? validateRows(parsed.rows, mapping, { sites, lng: i18n.language, decimal, factors, conversions, existingKeys }) : null),
    [parsed, mapping, missing.length, sites, i18n.language, decimal, factors, conversions, existingKeys],
  )

  const onFile = async (file: File | undefined) => {
    setDone(null)
    setFileError(null)
    if (!file) return
    if (file.size > 5 * 1024 * 1024 || !/\.(csv|txt)$/i.test(file.name)) return setFileError(t('app.import.fileError'))
    const p = parseCsv(await file.text())
    if (!p.headers.length || !p.rows.length) return setFileError(t('app.import.empty'))
    setFileName(file.name)
    setParsed(p)
    setMapping(guessMapping(p.headers))
  }

  const runImport = async () => {
    if (!validation || !org) return
    setBusy(true)
    let imported = 0
    try {
      for (let i = 0; i < validation.valid.length; i += 200) {
        const chunk = validation.valid.slice(i, i + 200).map((r) => ({ activity: { ...r.draft, import_hash: r.key }, results: r.results }))
        const { data, error } = await supabase.rpc('import_activities', { p_org: org.id, p_rows: chunk })
        if (error) throw error
        imported += data as number
      }
      setDone({ imported, skipped: validation.valid.length - imported + validation.duplicates.length })
      toast.success(t('app.import.doneToast', { count: imported }))
      setParsed(null)
      await reload()
    } catch {
      toast.error(t('errors.save'))
    } finally {
      setBusy(false)
    }
  }

  if (!can('editor')) return <Notice tone="warning">{t('app.readOnly')}</Notice>

  return (
    <div>
      <PageHeader
        title={t('app.import.title')}
        intro={t('app.import.intro')}
        actions={
          <Button variant="outline" className="min-h-11 md:min-h-9" onClick={() => downloadBlob('footnote-import-template.csv', TEMPLATE_CSV, 'text/csv;charset=utf-8')}>
            <Download aria-hidden="true" /> {t('app.import.template')}
          </Button>
        }
      />
      <ol className="mt-8 space-y-10">
        <li>
          <h2 className="text-2xl">1. {t('app.import.step1')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('app.import.step1Hint', { sites: sites.map((s) => s.name).join(', ') })}</p>
          <Field id="csv" label={t('app.import.file')} error={fileError} className="mt-3 max-w-md">
            <Input id="csv" type="file" accept=".csv,text/csv" className="h-11 md:h-9" onChange={(e) => onFile(e.target.files?.[0])} aria-invalid={!!fileError} />
          </Field>
          {done && (
            <Notice className="mt-4">
              {t('app.import.done', { imported: done.imported, skipped: done.skipped })}{' '}
              <Link className="underline" to={`/${lng}/app/data`}>{t('app.import.seeData')}</Link>
            </Notice>
          )}
        </li>

        {parsed && (
          <li>
            <h2 className="text-2xl">2. {t('app.import.step2')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('app.import.step2Hint', { file: fileName, count: parsed.rows.length })}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {FIELDS.map((f) => (
                <Field key={f} id={`map-${f}`} label={`${t(`app.import.fields.${f}`)}${REQUIRED.includes(f) ? ' *' : ''}`} error={REQUIRED.includes(f) && !mapping[f] ? t('app.import.mapRequired') : undefined}>
                  <NativeSelect id={`map-${f}`} value={mapping[f] ?? ''} onChange={(e) => setMapping((m) => ({ ...m, [f]: e.target.value || undefined }))}>
                    <option value="">{t('app.import.notInFile')}</option>
                    {parsed.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </NativeSelect>
                </Field>
              ))}
              <Field id="decimal" label={t('app.import.decimal')}>
                <NativeSelect id="decimal" value={decimal} onChange={(e) => setDecimal(e.target.value as Decimal)}>
                  <option value="auto">{t('app.import.decimalAuto')}</option>
                  <option value=",">{t('app.import.decimalComma')}</option>
                  <option value=".">{t('app.import.decimalPoint')}</option>
                </NativeSelect>
              </Field>
            </div>
          </li>
        )}

        {validation && (
          <li>
            <h2 className="text-2xl">3. {t('app.import.step3')}</h2>
            <p className="mt-2 text-sm" aria-live="polite">
              <strong>{t('app.import.ready', { count: validation.valid.length })}</strong> · {t('app.import.errors', { count: validation.errors.length })} · {t('app.import.duplicates', { count: validation.duplicates.length })}
            </p>
            {validation.errors.length > 0 && (
              <div className="mt-4 max-h-80 overflow-auto">
                <Table>
                  <caption className="sr-only">{t('app.import.errorTable')}</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">{t('app.import.line')}</TableHead>
                      <TableHead>{t('app.import.problem')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {validation.errors.map((e) => (
                      <TableRow key={e.line}>
                        <TableCell className="tabular-nums">{e.line}</TableCell>
                        <TableCell className="whitespace-normal">{e.fields.map((f) => t(`app.import.problems.${f}`)).join(' ')}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {validation.duplicates.length > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                {t('app.import.duplicateLines')} {validation.duplicates.map((d) => `${d.line} (${t(`app.import.dup.${d.reason}`)})`).join(', ')}
              </p>
            )}
            <Button className="mt-6 min-h-11" onClick={runImport} disabled={busy || validation.valid.length === 0} aria-busy={busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t('app.import.submit', { count: validation.valid.length })}
            </Button>
          </li>
        )}
      </ol>
    </div>
  )
}
