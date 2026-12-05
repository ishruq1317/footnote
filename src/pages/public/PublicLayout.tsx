import { Menu } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useParams } from 'react-router'
import { Footer } from '@/components/Footer'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAuth } from '@/lib/auth'

export function PublicHeader() {
  const { t } = useTranslation()
  const { lng } = useParams()
  const { user } = useAuth()
  const links = [
    { to: `/${lng}#how`, label: t('nav.how') },
    { to: `/${lng}/pricing`, label: t('nav.pricing') },
    { to: `/${lng}/faq`, label: t('nav.faq') },
  ]
  return (
    <header className="no-print border-b border-rule">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
        <Link to={`/${lng}`} className="rounded-sm">
          <Logo />
        </Link>
        <nav aria-label={t('nav.main')} className="hidden items-center gap-6 text-sm md:flex">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="text-muted-foreground hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Button asChild className="min-h-11 sm:min-h-9">
              <Link to={`/${lng}/app`}>{t('nav.openApp')}</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="min-h-11 sm:min-h-9">
                <Link to={`/${lng}/login`}>{t('nav.signIn')}</Link>
              </Button>
              <Button asChild className="hidden min-h-9 sm:inline-flex">
                <Link to={`/${lng}/signup`}>{t('nav.start')}</Link>
              </Button>
            </>
          )}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label={t('nav.menu')}>
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="bg-background">
              <SheetHeader>
                <SheetTitle>
                  <Logo />
                </SheetTitle>
              </SheetHeader>
              <nav aria-label={t('nav.main')} className="flex flex-col px-4">
                {[...links, { to: `/${lng}/signup`, label: t('nav.start') }].map((l) => (
                  <Link key={l.to} to={l.to} className="flex min-h-11 items-center border-b border-rule">
                    {l.label}
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
