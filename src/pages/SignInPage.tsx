import { useState } from 'react'

import { Button } from '../components/Button'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { useI18n } from '../hooks/useI18n'
import { useAuthStore } from '../store/auth'

export function SignInPage() {
  const signIn = useAuthStore((s) => s.signIn)
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const { t } = useI18n()

  async function onSignIn() {
    setSigning(true)
    setError(undefined)
    try {
      await signIn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSigning(false)
    }
  }

  return (
    <main className="relative mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-6 py-12 text-center">
      <LanguageSwitcher className="absolute top-4 right-6" />
      <h1 className="mb-4 font-serif text-5xl font-bold tracking-wide text-bronze-400">
        {t('signIn.title')}
      </h1>
      <p className="mb-8 text-lg text-stone-400">{t('signIn.subtitle')}</p>
      <p className="mb-8 max-w-md text-sm leading-relaxed text-parchment-200">
        {t('signIn.intro')}
      </p>
      <Button onClick={() => void onSignIn()} disabled={signing}>
        {signing ? t('signIn.redirecting') : t('signIn.button')}
      </Button>
      {error && <p className="mt-3 text-sm text-blood-600">{error}</p>}
    </main>
  )
}
