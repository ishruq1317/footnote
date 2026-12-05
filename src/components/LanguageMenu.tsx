import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { LANG_NAMES, LANGS, type Lang } from '@/i18n'
import { cn } from '@/lib/utils'

export const swapLang = (path: string, lng: Lang) => path.replace(/^\/[a-z]{2}(?=\/|$)/, `/${lng}`)

/** Languages listed by their own names. A native select: keyboard and screen-reader friendly. */
export function LanguageMenu({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <label className={cn('inline-flex items-center gap-1', className)}>
      <span className="sr-only">{t('common.language')}</span>
      <select
        value={i18n.language}
        onChange={(e) => navigate(swapLang(location.pathname, e.target.value as Lang) + location.search)}
        className="min-h-11 cursor-pointer rounded-md bg-transparent px-1 text-inherit hover:text-foreground focus-visible:outline-2 sm:min-h-8"
      >
        {LANGS.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANG_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  )
}
