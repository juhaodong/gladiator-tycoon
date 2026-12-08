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

  // 标题画面：竞技场全景压夜幕蓝，七流派立绘一字排开，标题和登录键压在中间
  const base = import.meta.env.BASE_URL
  const lineup = ['murmillo', 'thraex', 'barbarian', 'pugil', 'hoplo', 'archer', 'veles']
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-12 text-center">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${base}ui/arena-backdrop.webp)` }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,rgba(5,10,30,.55),rgba(5,10,30,.95))]" />
      <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(-60deg,transparent_0_34px,rgba(255,255,255,.03)_34px_36px)]" />

      {/* 七流派一字排开，压在底部 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[46vh] items-end justify-center max-md:h-[34vh] max-md:opacity-60">
        {lineup.map((g, i) => (
          <img
            key={g}
            src={`${base}portraits/${g}-${i % 2 ? 'red' : 'blue'}.webp`}
            alt=""
            className="-mx-[2.2vw] h-full w-auto object-contain object-bottom opacity-90"
            style={{
              zIndex: 10 - Math.abs(i - 3),
              transform: `scale(${1 - Math.abs(i - 3) * 0.06})`,
              transformOrigin: 'bottom',
            }}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-night-950 to-transparent" />

      <LanguageSwitcher className="absolute top-4 right-6 z-10 bg-night-900/80" />
      <div className="relative z-10 -mt-[22vh]">
        <div className="kicker text-xl text-gold-400">GLADIATOR TYCOON</div>
        <h1 className="title-hero mt-2 text-7xl max-md:text-5xl">{t('signIn.title')}</h1>
        <p className="mt-3 text-lg text-ink-700">{t('signIn.subtitle')}</p>
        <p className="mx-auto mt-6 max-w-md text-sm leading-relaxed text-ink-500">
          {t('signIn.intro')}
        </p>
        <Button
          onClick={() => void onSignIn()}
          disabled={signing}
          className="mt-8 px-12 py-3 text-xl [--cut:14px]"
        >
          {signing ? t('signIn.redirecting') : t('signIn.button')}
        </Button>
        {error && <p className="mt-3 text-sm text-verm-300">{error}</p>}
      </div>
    </main>
  )
}
