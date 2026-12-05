// Outside readers: the frozen snapshot behind a share link, read through one database function.
import { Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { useTitle } from '@/components/common'
import { Logo } from '@/components/Logo'
import { PageSkeleton } from '@/components/PageSkeleton'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import type { ReportSnapshot } from '@/report/build'
import { ReportView } from '@/report/ReportView'

export function SharedReport() {
  const { t } = useTranslation()
  const { lng, token } = useParams()
  const [state, setState] = useState<{ snapshot: ReportSnapshot | null; loading: boolean }>({ snapshot: null, loading: true })
  useTitle(state.snapshot ? `${state.snapshot.org.name} · ${state.snapshot.year}` : t('shared.title'))

  useEffect(() => {
    // Shared links should not end up in search engines.
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    let live = true
    void supabase.rpc('get_shared_report', { p_token: token ?? '' }).then(({ data }) => {
      if (live) setState({ snapshot: (data as ReportSnapshot | null) ?? null, loading: false })
    })
    return () => {
      live = false
    }
  }, [token])

  if (state.loading) return <PageSkeleton />
  if (!state.snapshot) {
    return (
      <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-6">
        <Logo />
        <h1 className="text-4xl">{t('shared.invalidTitle')}</h1>
        <p className="text-muted-foreground">{t('shared.invalidBody')}</p>
        <Button asChild variant="outline" className="min-h-11"><Link to={`/${lng}`}>{t('shared.home')}</Link></Button>
      </main>
    )
  }
  return (
    <main id="main" className="min-h-dvh bg-secondary/60 py-6 print:bg-transparent print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4">
        <p className="text-xs text-muted-foreground">{t('shared.frozen')}</p>
        <Button variant="outline" size="sm" className="min-h-11 md:min-h-8" onClick={() => window.print()}><Printer aria-hidden="true" /> {t('app.reports.print')}</Button>
      </div>
      <ReportView snapshot={state.snapshot} />
    </main>
  )
}
