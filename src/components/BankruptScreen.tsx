// 终局：还不上高利贷。
//
// 这是这个游戏目前唯一的输法，所以它不该是一个 alert。
// 它盖住整块屏幕、写清楚你撑了多久、留下几个数字，
// 然后只给一个按钮 —— 重开。存档到这里就作废了。

import { useState } from 'react'

import { Button } from './Button'
import type { Save } from '../models/Save'

interface Props {
  save: Save
  onRestart: () => void
}

export function BankruptScreen({ save, onRestart }: Props) {
  const [confirming, setConfirming] = useState(false)
  const { manager } = save
  const days = save.bankruptAt ?? manager.dayIndex
  const owed = save.debt?.amount ?? 0
  const left = save.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired')
  const buried = save.fighters.filter((f) => f.status === 'dead')

  return (
    <div className="absolute inset-0 z-[100] grid place-items-center bg-sand-950 px-4">
      {/* 血色慢慢从下面漫上来 —— 不用动画库，一个渐变就够了 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_60%_at_50%_120%,rgba(122,26,26,.55),transparent_70%)]" />

      <div className="relative w-full max-w-lg text-center">
        <div className="font-serif text-[11px] uppercase tracking-[0.5em] text-blood-400/80">
          Ludus Clausus
        </div>
        <h1 className="mt-3 font-serif text-5xl tracking-widest text-parchment-100 drop-shadow-[0_2px_10px_rgba(0,0,0,.9)]">
          学校易主
        </h1>

        <div className="rule-bronze my-7" />

        <p className="font-serif text-base leading-8 text-ink-300">
          第 {days} 日，放贷人带着人来了。
          <br />
          账上还欠 <span className="text-blood-400">{owed.toLocaleString()}</span> 枚金币，
          <br />
          门、沙、以及还站着的 {left.length} 个人，都归了别人。
        </p>

        <div className="mx-auto mt-8 grid max-w-sm grid-cols-3 gap-px overflow-hidden rounded-sm border border-bronze-600/30 bg-bronze-600/20">
          <Stat label="撑了" value={`${days} 天`} />
          <Stat label="声望" value={manager.prestige.toLocaleString()} />
          <Stat label="埋掉" value={`${buried.length} 人`} />
        </div>

        <div className="mt-10">
          {confirming ? (
            <div className="space-y-3">
              <p className="font-serif text-sm text-ink-500">
                重开会抹掉这份存档 —— 名册、设施、所有战绩。
              </p>
              <div className="flex justify-center gap-3">
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  再看一会儿
                </Button>
                <Button onClick={onRestart}>抹掉，重来</Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => setConfirming(true)}>从头再来</Button>
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-sand-950 px-3 py-3">
      <div className="text-[10px] uppercase tracking-[0.2em] text-ink-500">{label}</div>
      <div className="mt-1 font-serif text-lg tabular-nums text-parchment-100">{value}</div>
    </div>
  )
}
