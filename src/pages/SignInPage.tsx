import { useState } from 'react'

import { Button } from '../components/Button'
import { useAuthStore } from '../store/auth'

export function SignInPage() {
  const signIn = useAuthStore((s) => s.signIn)
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState<string | undefined>()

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
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-6 py-12 text-center">
      <h1 className="mb-4 font-serif text-5xl font-bold tracking-wide text-bronze-400">
        竞技场经理
      </h1>
      <p className="mb-8 text-lg text-stone-400">
        Gladiator Tycoon —— 单机角斗士经营模拟
      </p>
      <p className="mb-8 max-w-md text-sm leading-relaxed text-parchment-200">
        使用 Google 帐号登录以创建你的竞技场。存档将同步到你的私有 Firestore 文档；
        离线时也可继续游玩，联网后自动同步。
      </p>
      <Button onClick={() => void onSignIn()} disabled={signing}>
        {signing ? '正在跳转……' : '使用 Google 登录'}
      </Button>
      {error && <p className="mt-3 text-sm text-blood-600">{error}</p>}
    </main>
  )
}
