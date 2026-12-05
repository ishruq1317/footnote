import {
  BookOpen, FileText, LayoutDashboard, LogOut, Menu, Moon, Plus, RefreshCw, Settings, Sun, Table2, Target, Upload,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { Notice } from '@/components/common'
import { Footer } from '@/components/Footer'
import { Logo } from '@/components/Logo'
import { PageSkeleton } from '@/components/PageSkeleton'
import { Button } from '@/components/ui/button'
import { CommandDialog, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { CATEGORY_KEYS } from '@/engine'
import { useAuth } from '@/lib/auth'
import { useOrg } from '@/lib/org'
import { supabase } from '@/lib/supabase'
import { setTheme, useIsDark } from '@/lib/theme'
import { cn } from '@/lib/utils'

function useNav() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const base = `/${lng}/app`
  return [
    { to: base, label: t('app.nav.dashboard'), icon: LayoutDashboard, end: true },
    { to: `${base}/data`, label: t('app.nav.data'), icon: Table2 },
    { to: `${base}/import`, label: t('app.nav.import'), icon: Upload },
    { to: `${base}/targets`, label: t('app.nav.targets'), icon: Target },
    { to: `${base}/reports`, label: t('app.nav.reports'), icon: FileText },
    { to: `${base}/factors`, label: t('app.nav.factors'), icon: BookOpen },
    { to: `${base}/settings`, label: t('app.nav.settings'), icon: Settings },
  ]
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const nav = useNav()
  return (
    <ul className="space-y-0.5">
      {nav.map((n) => (
        <li key={n.to}>
          <NavLink
            to={n.to}
            end={n.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn('flex min-h-11 items-center gap-3 rounded-md px-3 text-sm md:min-h-9', isActive ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground')
            }
          >
            <n.icon className="size-4" aria-hidden="true" />
            {n.label}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

/** Ctrl/Cmd K: jump anywhere, or add data for any category. */
function CommandPalette() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const nav = useNav()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const go = (to: string) => {
    setOpen(false)
    navigate(to)
  }
  return (
    <>
      <Button variant="outline" className="hidden min-h-9 gap-2 text-muted-foreground md:inline-flex" onClick={() => setOpen(true)}>
        {t('app.palette.open')}
        <kbd className="rounded border border-rule px-1 text-[11px]">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title={t('app.palette.title')} description={t('app.palette.description')}>
        <Command>
          <CommandInput placeholder={t('app.palette.placeholder')} />
          <CommandList>
            <CommandEmpty>{t('app.palette.empty')}</CommandEmpty>
            <CommandGroup heading={t('app.palette.add')}>
              {CATEGORY_KEYS.map((c) => (
                <CommandItem key={c} value={`${t('app.palette.addPrefix')} ${t(`categories.${c}`)}`} onSelect={() => go(`/${lng}/app/data/new?category=${c}`)}>
                  <Plus aria-hidden="true" /> {t('app.palette.addPrefix')} {t(`categories.${c}`)}
                </CommandItem>
              ))}
              <CommandItem value={t('app.nav.import')} onSelect={() => go(`/${lng}/app/import`)}>
                <Upload aria-hidden="true" /> {t('app.nav.import')}
              </CommandItem>
            </CommandGroup>
            <CommandGroup heading={t('app.palette.goTo')}>
              {nav.map((n) => (
                <CommandItem key={n.to} value={n.label} onSelect={() => go(n.to)}>
                  <n.icon aria-hidden="true" /> {n.label}
                </CommandItem>
              ))}
              <CommandItem value={t('app.recalc.title')} onSelect={() => go(`/${lng}/app/recalculate`)}>
                <RefreshCw aria-hidden="true" /> {t('app.recalc.title')}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}

function ThemeToggle() {
  const { t } = useTranslation()
  const dark = useIsDark()
  return (
    <Button variant="ghost" size="icon" className="size-11 md:size-9" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? t('app.theme.light') : t('app.theme.dark')}>
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  )
}

export function AppLayout() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { org, memberships, selectOrg, loading, error, results, factors, can } = useOrg()
  const [menuOpen, setMenuOpen] = useState(false)

  const usesSample = useMemo(() => {
    const sample = new Set(factors.filter((f) => f.is_sample).map((f) => f.id))
    return results.some((r) => sample.has(r.factor_id))
  }, [results, factors])
  const staleCount = results.filter((r) => r.stale).length

  if (loading) return <PageSkeleton />
  const onOnboarding = location.pathname.endsWith('/onboarding')
  if (!error && !org && !onOnboarding) return <Navigate to={`/${lng}/app/onboarding`} replace />

  // Leave the guarded routes first, or the guard races us to /login?next=…
  const signOut = async () => {
    navigate(`/${lng}`, { replace: true })
    await supabase.auth.signOut()
  }

  const sidebar = (
    <div className="flex h-full flex-col gap-6">
      <Link to={`/${lng}/app`} className="rounded-sm px-3">
        <Logo />
      </Link>
      {memberships.length > 1 && (
        <label className="block px-3 text-xs text-muted-foreground">
          {t('app.company')}
          <select className="mt-1 h-11 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground md:h-9" value={org?.id} onChange={(e) => selectOrg(e.target.value)}>
            {memberships.map((m) => (
              <option key={m.org.id} value={m.org.id}>
                {m.org.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <nav aria-label={t('app.nav.label')}>
        <NavList onNavigate={() => setMenuOpen(false)} />
      </nav>
      <div className="mt-auto space-y-1 px-3 text-xs text-muted-foreground">
        <p className="truncate" title={user?.email ?? ''}>
          {user?.is_anonymous ? t('app.demoVisitor') : user?.email}
        </p>
        <button type="button" onClick={signOut} className="flex min-h-11 cursor-pointer items-center gap-2 hover:text-foreground md:min-h-8">
          <LogOut className="size-3.5" aria-hidden="true" /> {t('app.signOut')}
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-dvh">
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-rule py-5 md:block">{sidebar}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-16 items-center justify-between gap-3 border-b border-rule px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label={t('nav.menu')}>
                  <Menu aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 bg-background py-5">
                <SheetHeader className="sr-only">
                  <SheetTitle>{t('nav.menu')}</SheetTitle>
                </SheetHeader>
                {sidebar}
              </SheetContent>
            </Sheet>
            <p className="truncate font-serif text-xl">{org?.name}</p>
          </div>
          <div className="flex items-center gap-1">
            <CommandPalette />
            <ThemeToggle />
            {can('editor') && (
              <Button asChild className="min-h-11 md:min-h-9">
                <Link to={`/${lng}/app/data/new`}>
                  <Plus aria-hidden="true" />
                  <span className="hidden sm:inline">{t('app.addBill')}</span>
                  <span className="sr-only sm:hidden">{t('app.addBill')}</span>
                </Link>
              </Button>
            )}
          </div>
        </header>
        <main id="main" className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto max-w-6xl space-y-3">
            {org?.is_demo && <Notice className="no-print">{t('app.demoBanner')}</Notice>}
            {usesSample && <Notice tone="warning">{t('app.sampleBanner')}</Notice>}
            {staleCount > 0 && can('editor') && !location.pathname.endsWith('/recalculate') && (
              <Notice tone="warning" className="no-print">
                {t('app.staleBanner', { count: staleCount })}{' '}
                <Link className="underline" to={`/${lng}/app/recalculate`}>
                  {t('app.staleReview')}
                </Link>
              </Notice>
            )}
            {error && <Notice tone="warning">{t('errors.load')}</Notice>}
          </div>
          <div className="mx-auto mt-4 max-w-6xl">
            <Outlet />
          </div>
        </main>
        <Footer />
      </div>
    </div>
  )
}
