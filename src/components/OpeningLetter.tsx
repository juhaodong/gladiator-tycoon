// 开场信。新玩家第一次进院子时唯一会读的东西，所以它必须一次说清三件事：
//   你是谁、这地方靠什么转、第一步做什么。
//
// 用信笺而不是「教程弹窗」：这个游戏里所有重要的通知都是信（讣告、借据），
// 保持同一种语言。它也顺带定下调子 —— 你是个经营者，不是英雄。

import { useI18n } from '../hooks/useI18n'
import { Button } from './Button'

interface Props {
  managerName: string
  gold: number
  onClose(): void
}

export function OpeningLetter({ managerName, gold, onClose }: Props) {
  const { t, rich } = useI18n()
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-night-950/85 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-xl overflow-hidden parchment cut-card [--cut:18px] shadow-2xl shadow-black/80">
        <div className="h-1.5 bg-gradient-to-r from-cobalt-500 via-gold-400 to-cobalt-500" />

        <div className="px-8 py-7 text-ink-900">
          <div className="text-[12px] uppercase tracking-[0.35em] text-ink-500">
            {t('letter.header')}
          </div>
          <h2 className="mt-2 font-serif text-2xl tracking-wide">
            {t('letter.salutation', { name: managerName })}
          </h2>

          <div className="mt-4 space-y-3 font-serif text-[15px] leading-7">
            <p>
              {rich('letter.p1', {
                gold: <span className="font-semibold text-blood-700">{gold.toLocaleString()}</span>,
              })}
            </p>
            <p>
              {rich('letter.p2', {
                rule: <span className="font-semibold">{t('letter.rule')}</span>,
              })}
            </p>
            <p>
              {rich('letter.p3', {
                death: <span className="font-semibold text-blood-700">{t('letter.death')}</span>,
              })}
            </p>
            <p className="text-ink-700">{t('letter.p4')}</p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-ink-900/15 pt-4">
            <span className="text-[13px] text-ink-500">{t('letter.farewell')}</span>
            <Button onClick={onClose}>{t('letter.accept')}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
