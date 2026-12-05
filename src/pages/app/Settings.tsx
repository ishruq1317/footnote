import { Copy, Download, Loader2, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Field, Notice, PageHeader } from '@/components/common'
import { NativeSelect } from '@/components/NativeSelect'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/lib/auth'
import { countryName, CURRENCIES, sortedCountries } from '@/lib/countries'
import { downloadBlob } from '@/lib/download'
import { fmtDate, parseLocaleNumber } from '@/lib/format'
import { useOrg } from '@/lib/org'
import { clearStoredPrefs, getPrefs } from '@/lib/prefs'
import { supabase } from '@/lib/supabase'
import { setTheme } from '@/lib/theme'
import type { Role, Site } from '@/lib/types'

const field = 'h-11 md:h-9'

function Company() {
  const { t, i18n } = useTranslation()
  const { org, reload, can } = useOrg()
  const owner = can('owner')
  const [f, setF] = useState({
    name: org!.name, country: org!.country, employees: org!.employees?.toString() ?? '', revenue: org!.revenue?.toString() ?? '',
    currency: org!.currency, reporting_year: String(org!.reporting_year), base_year: org!.base_year?.toString() ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const num = (v: string) => (v.trim() ? parseLocaleNumber(v, i18n.language) : null)
    const employees = num(f.employees), revenue = num(f.revenue), ry = Number(f.reporting_year), by = f.base_year ? Number(f.base_year) : null
    if (!f.name.trim()) return setError(t('validation.required'))
    if ((f.employees && employees === null) || (f.revenue && revenue === null) || !(ry >= 2000 && ry <= 2100) || (by !== null && !(by >= 2000 && by <= ry))) return setError(t('validation.number'))
    setError(null)
    const { error: err } = await supabase.from('organisations').update({ name: f.name.trim(), country: f.country, employees, revenue, currency: f.currency, reporting_year: ry, base_year: by }).eq('id', org!.id)
    if (err) return toast.error(t('errors.save'))
    toast.success(t('common.saved'))
    await reload()
  }
  return (
    <form onSubmit={submit} noValidate className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {!owner && <Notice className="sm:col-span-2">{t('app.settings.ownerOnly')}</Notice>}
      <fieldset disabled={!owner} className="contents">
        <Field id="c-name" label={t('app.onboarding.name')} error={error} className="sm:col-span-2">
          <Input id="c-name" className={field} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={!!error} />
        </Field>
        <Field id="c-country" label={t('app.onboarding.country')}>
          <NativeSelect id="c-country" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}>
            {sortedCountries(i18n.language).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </NativeSelect>
        </Field>
        <Field id="c-currency" label={t('app.onboarding.currency')}>
          <NativeSelect id="c-currency" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </NativeSelect>
        </Field>
        <Field id="c-emp" label={t('app.onboarding.employees')}>
          <Input id="c-emp" inputMode="numeric" className={field} value={f.employees} onChange={(e) => setF({ ...f, employees: e.target.value })} />
        </Field>
        <Field id="c-rev" label={t('app.onboarding.revenue')}>
          <Input id="c-rev" inputMode="decimal" className={field} value={f.revenue} onChange={(e) => setF({ ...f, revenue: e.target.value })} />
        </Field>
        <Field id="c-ry" label={t('app.onboarding.reportingYear')}>
          <Input id="c-ry" inputMode="numeric" className={field} value={f.reporting_year} onChange={(e) => setF({ ...f, reporting_year: e.target.value })} />
        </Field>
        <Field id="c-by" label={t('app.onboarding.baseYear')}>
          <Input id="c-by" inputMode="numeric" className={field} value={f.base_year} onChange={(e) => setF({ ...f, base_year: e.target.value })} />
        </Field>
        {owner && <div><Button type="submit" className="min-h-11 md:min-h-9">{t('common.save')}</Button></div>}
      </fieldset>
    </form>
  )
}

function Sites() {
  const { t, i18n } = useTranslation()
  const { org, sites, activities, reload, can } = useOrg()
  const [name, setName] = useState('')
  const [country, setCountry] = useState(org!.country)
  const [error, setError] = useState<string | null>(null)
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError(t('validation.required'))
    setError(null)
    const { error: err } = await supabase.from('sites').insert({ organisation_id: org!.id, name: name.trim(), country })
    if (err) return toast.error(t('errors.save'))
    setName('')
    await reload()
  }
  const remove = async (s: Site) => {
    const { error: err } = await supabase.from('sites').delete().eq('id', s.id)
    if (err) return toast.error(t('errors.save'))
    toast.success(t('app.settings.siteRemoved', { name: s.name }))
    await reload()
  }
  return (
    <div className="max-w-3xl space-y-6">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('app.settings.site')}</TableHead>
            <TableHead>{t('app.onboarding.country')}</TableHead>
            <TableHead className="text-right">{t('app.settings.records')}</TableHead>
            <TableHead><span className="sr-only">{t('common.delete')}</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sites.map((s) => {
            const count = activities.filter((a) => a.site_id === s.id).length
            return (
              <TableRow key={s.id}>
                <TableCell>{s.name}</TableCell>
                <TableCell>{countryName(s.country, i18n.language)}</TableCell>
                <TableCell className="text-right tabular-nums">{count}</TableCell>
                <TableCell className="text-right">
                  {can('owner') && sites.length > 1 && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-11 md:size-8" aria-label={t('app.settings.removeSite', { name: s.name })}><Trash2 aria-hidden="true" /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('app.settings.removeSite', { name: s.name })}</AlertDialogTitle>
                          <AlertDialogDescription>{t('app.settings.removeSiteBody', { count })}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => remove(s)}>{t('app.settings.removeSite', { name: s.name })}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {can('owner') && (
        <form onSubmit={add} noValidate className="flex flex-wrap items-end gap-3">
          <Field id="s-name" label={t('app.settings.site')} error={error}>
            <Input id="s-name" className={field} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
          </Field>
          <Field id="s-country" label={t('app.onboarding.country')}>
            <NativeSelect id="s-country" value={country} onChange={(e) => setCountry(e.target.value)}>
              {sortedCountries(i18n.language).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </NativeSelect>
          </Field>
          <Button type="submit" className="min-h-11 md:min-h-9"><Plus aria-hidden="true" /> {t('app.settings.addSite')}</Button>
        </form>
      )}
    </div>
  )
}

interface Member { user_id: string; email: string | null; role: Role; is_anonymous: boolean }
interface Invite { id: string; code: string; role: Role; email: string | null; expires_at: string; accepted_at: string | null }

function Team() {
  const { t, i18n } = useTranslation()
  const { lng } = useParams()
  const { org, can } = useOrg()
  const { user } = useAuth()
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [role, setRole] = useState<Role>('editor')
  const [email, setEmail] = useState('')
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('org_members', { p_org: org!.id })
    setMembers((data as Member[]) ?? [])
    if (can('owner')) {
      const { data: inv } = await supabase.from('invites').select('*').eq('organisation_id', org!.id).is('accepted_at', null).order('expires_at', { ascending: false })
      setInvites((inv as Invite[]) ?? [])
    }
  }, [org, can])
  useEffect(() => {
    void load()
  }, [load])

  const link = (i: Invite) => `${location.origin}/${lng}/invite/${i.code}`
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    toast.success(t('app.reports.copied'))
  }
  const invite = async (e: FormEvent) => {
    e.preventDefault()
    const { data, error } = await supabase.from('invites').insert({ organisation_id: org!.id, role, email: email.trim() || null }).select('*').single()
    if (error) return toast.error(t('errors.save'))
    setEmail('')
    await load()
    await copy(link(data as Invite))
  }
  const changeRole = async (m: Member, r: Role) => {
    const { error } = await supabase.from('memberships').update({ role: r }).eq('organisation_id', org!.id).eq('user_id', m.user_id)
    if (error) return toast.error(t('errors.save'))
    await load()
  }
  const removeMember = async (m: Member) => {
    const { error } = await supabase.from('memberships').delete().eq('organisation_id', org!.id).eq('user_id', m.user_id)
    if (error) return toast.error(t('errors.save'))
    await load()
  }
  const revoke = async (i: Invite) => {
    await supabase.from('invites').delete().eq('id', i.id)
    await load()
  }
  const label = (m: Member) => (m.is_anonymous ? t('app.settings.demoVisitor') : m.email ?? '—')

  return (
    <div className="max-w-3xl space-y-8">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('app.settings.member')}</TableHead>
            <TableHead>{t('app.settings.role')}</TableHead>
            <TableHead><span className="sr-only">{t('common.delete')}</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((m) => {
            const editable = can('owner') && m.user_id !== user?.id
            return (
              <TableRow key={m.user_id}>
                <TableCell>{label(m)}{m.user_id === user?.id && <span className="ml-2 text-xs text-muted-foreground">({t('app.settings.you')})</span>}</TableCell>
                <TableCell>
                  {editable ? (
                    <NativeSelect aria-label={t('app.settings.roleFor', { name: label(m) })} className="w-36" value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}>
                      {(['viewer', 'editor', 'owner'] as const).map((r) => <option key={r} value={r}>{t(`app.settings.roles.${r}`)}</option>)}
                    </NativeSelect>
                  ) : t(`app.settings.roles.${m.role}`)}
                </TableCell>
                <TableCell className="text-right">
                  {editable && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-11 md:size-8" aria-label={t('app.settings.removeMember', { name: label(m) })}><Trash2 aria-hidden="true" /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('app.settings.removeMember', { name: label(m) })}</AlertDialogTitle>
                          <AlertDialogDescription>{t('app.settings.removeMemberBody')}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => removeMember(m)}>{t('app.settings.removeMember', { name: label(m) })}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="text-sm text-muted-foreground">{t('app.settings.rolesHelp')}</p>

      {can('owner') && !org!.is_demo && (
        <section aria-labelledby="invites" className="space-y-4">
          <h3 id="invites" className="text-2xl">{t('app.settings.invites')}</h3>
          <p className="text-sm text-muted-foreground">{t('app.settings.invitesHelp')}</p>
          <form onSubmit={invite} className="flex flex-wrap items-end gap-3">
            <Field id="i-email" label={t('app.settings.inviteEmail')}>
              <Input id="i-email" type="email" autoComplete="off" className={field} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field id="i-role" label={t('app.settings.role')}>
              <NativeSelect id="i-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {(['viewer', 'editor'] as const).map((r) => <option key={r} value={r}>{t(`app.settings.roles.${r}`)}</option>)}
              </NativeSelect>
            </Field>
            <Button type="submit" className="min-h-11 md:min-h-9"><Plus aria-hidden="true" /> {t('app.settings.createInvite')}</Button>
          </form>
          {invites.length > 0 && (
            <ul className="divide-y divide-rule border-y border-rule">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>{i.email ?? t('app.settings.anyone')} · {t(`app.settings.roles.${i.role}`)} · {t('app.settings.expires', { date: fmtDate(i.expires_at, i18n.language) })}</span>
                  <span className="flex gap-1">
                    <Button variant="ghost" size="sm" className="min-h-11 md:min-h-8" onClick={() => copy(link(i))}><Copy aria-hidden="true" /> {t('app.reports.copy')}</Button>
                    <Button variant="ghost" size="sm" className="min-h-11 text-destructive md:min-h-8" onClick={() => revoke(i)}>{t('app.reports.revoke')}</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

const TABLES = ['sites', 'activity_records', 'results', 'targets', 'actions', 'reports'] as const

function Account() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { memberships } = useOrg()
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const theme = getPrefs().theme ?? 'system'
  const word = user?.email ?? t('app.settings.deleteWord')

  const exportData = async () => {
    const companies = []
    for (const m of memberships) {
      const data: Record<string, unknown> = { organisation: m.org, role: m.role }
      for (const table of TABLES) data[table] = (await supabase.from(table).select('*').eq('organisation_id', m.org.id)).data
      companies.push(data)
    }
    const out = { exported_at: new Date().toISOString(), account: { id: user?.id, email: user?.email, created_at: user?.created_at }, companies }
    downloadBlob(`footnote-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(out, null, 2), 'application/json')
  }

  const deleteAccount = async () => {
    setBusy(true)
    try {
      // Evidence files first: companies where this user is the only owner are deleted with the account.
      for (const m of memberships.filter((x) => x.role === 'owner')) {
        const { data: ms } = await supabase.rpc('org_members', { p_org: m.org.id })
        if ((ms as Member[] | null)?.some((x) => x.role === 'owner' && x.user_id !== user?.id)) continue
        const { data: files } = await supabase.storage.from('evidence').list(m.org.id, { limit: 1000 })
        if (files?.length) await supabase.storage.from('evidence').remove(files.map((f) => `${m.org.id}/${f.name}`))
      }
      const { error } = await supabase.rpc('delete_my_account')
      if (error) throw error
      clearStoredPrefs()
      await supabase.auth.signOut()
      navigate(`/${lng}`, { replace: true })
      toast.success(t('app.settings.deleted'))
    } catch {
      toast.error(t('errors.save'))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-10">
      <section className="space-y-2">
        <h3 className="text-2xl">{t('app.settings.profile')}</h3>
        <p className="text-sm">{user?.is_anonymous ? t('app.settings.demoVisitor') : user?.email}</p>
      </section>
      <section className="space-y-2">
        <h3 className="text-2xl">{t('app.settings.theme')}</h3>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="sr-only">{t('app.settings.theme')}</legend>
          {(['system', 'light', 'dark'] as const).map((v) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-8">
              <input type="radio" name="theme" value={v} defaultChecked={theme === v} onChange={() => setTheme(v)} className="accent-pine" />
              {t(`app.settings.themes.${v}`)}
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-muted-foreground">{t('app.settings.themeNote')}</p>
      </section>
      <section className="space-y-3">
        <h3 className="text-2xl">{t('app.settings.export')}</h3>
        <p className="text-sm text-muted-foreground">{t('app.settings.exportHelp')}</p>
        <Button variant="outline" className="min-h-11 md:min-h-9" onClick={exportData}><Download aria-hidden="true" /> {t('app.settings.exportButton')}</Button>
      </section>
      <section className="space-y-3 border-t border-rule pt-8">
        <h3 className="text-2xl text-destructive">{t('app.settings.delete')}</h3>
        <p className="text-sm text-muted-foreground">{t('app.settings.deleteHelp')}</p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="min-h-11 md:min-h-9">{t('app.settings.deleteButton')}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('app.settings.deleteTitle')}</AlertDialogTitle>
              <AlertDialogDescription>{t('app.settings.deleteBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <Field id="d-confirm" label={t('app.settings.deleteType', { word })}>
              <Input id="d-confirm" autoComplete="off" className={field} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
              <AlertDialogAction disabled={confirm.trim() !== word || busy} onClick={(e) => { e.preventDefault(); void deleteAccount() }} className="bg-destructive text-white hover:bg-destructive/90">
                {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
                {t('app.settings.deleteConfirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>
    </div>
  )
}

export function Settings() {
  const { t } = useTranslation()
  const { org } = useOrg()
  if (!org) return null
  return (
    <div className="space-y-8">
      <PageHeader title={t('app.settings.title')} />
      <Tabs defaultValue="company">
        <TabsList className="no-print">
          <TabsTrigger value="company" className="min-h-11 md:min-h-8">{t('app.settings.company')}</TabsTrigger>
          <TabsTrigger value="sites" className="min-h-11 md:min-h-8">{t('app.settings.sites')}</TabsTrigger>
          <TabsTrigger value="team" className="min-h-11 md:min-h-8">{t('app.settings.team')}</TabsTrigger>
          <TabsTrigger value="account" className="min-h-11 md:min-h-8">{t('app.settings.account')}</TabsTrigger>
        </TabsList>
        <TabsContent value="company" className="pt-6"><Company key={org.id} /></TabsContent>
        <TabsContent value="sites" className="pt-6"><Sites /></TabsContent>
        <TabsContent value="team" className="pt-6"><Team /></TabsContent>
        <TabsContent value="account" className="pt-6"><Account /></TabsContent>
      </Tabs>
    </div>
  )
}
