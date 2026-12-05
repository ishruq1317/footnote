import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { useTitle } from '@/components/common'
import { HeroFigure } from '@/components/HeroFigure'
import { LanguageMenu } from '@/components/LanguageMenu'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export const emailEnabled = import.meta.env.VITE_EMAIL_ENABLED === 'true'
export const googleEnabled = import.meta.env.VITE_GOOGLE_ENABLED === 'true'

/** Split screen: brand panel on Paper with one large cited figure; the form on the other side. */
export function AuthLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  const { lng } = useParams()
  useTitle(title)
  return (
    <div className="grid min-h-dvh md:grid-cols-2">
      <aside className="flex flex-col justify-between gap-6 border-b border-rule bg-paper px-6 py-5 md:border-r md:border-b-0 md:px-12 md:py-10">
        <Link to={`/${lng}`} className="self-start rounded-sm">
          <Logo className="text-3xl" />
        </Link>
        <div className="hidden md:block">
          <p className="max-w-sm font-serif text-3xl leading-tight">{t('auth.promise')}</p>
          <HeroFigure className="mt-10" size="text-8xl" />
        </div>
        <p className="text-sm text-muted-foreground md:hidden">{t('auth.promise')}</p>
        <span className="hidden md:block" />
      </aside>
      <main id="main" className="flex flex-col px-6 py-6 md:px-12 md:py-10">
        <div className="flex justify-end text-sm text-muted-foreground">
          <LanguageMenu />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
          <h1 className="text-4xl">{title}</h1>
          {intro && <div className="mt-2 text-muted-foreground">{intro}</div>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  )
}

/** Password with show/hide and a Caps Lock hint. */
export function PasswordInput({ id, ...props }: ComponentProps<typeof Input> & { id: string }) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const [caps, setCaps] = useState(false)
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)
  return (
    <div>
      <div className="relative">
        <Input id={id} type={visible ? 'text' : 'password'} className="h-11 pr-12" onKeyUp={onKey} onKeyDown={onKey} {...props} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-0 right-0 size-11"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-pressed={visible}
          aria-controls={id}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
      {caps && (
        <p className="mt-1 text-xs text-ochre-text" role="status">
          {t('auth.capsLock')}
        </p>
      )}
    </div>
  )
}

/** 0-4: length, mixed case, digits, symbols. A hint, not a gate; the server enforces the minimum. */
export function passwordScore(pw: string) {
  if (pw.length < 10) return 0
  return Math.min(4, 1 + [/[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw), pw.length >= 16].filter(Boolean).length)
}

export function StrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation()
  const score = passwordScore(password)
  const labels = ['tooShort', 'weak', 'fair', 'good', 'strong'] as const
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= score ? (score < 2 ? 'bg-destructive' : score < 3 ? 'bg-ochre' : 'bg-pine') : 'bg-rule'}`} />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t(`auth.strength.${labels[score]}`)}</p>
    </div>
  )
}

export const authLink = 'underline underline-offset-4 hover:text-foreground'
