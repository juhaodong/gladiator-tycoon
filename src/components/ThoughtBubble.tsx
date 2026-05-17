// AVG / 视觉小说风格的"思考浮窗"。
// 当一个 action-announce 事件出现时浮出，reasoning 用打字机效果。
// 调用方应给本组件传 React `key`（如 announce index）以触发 remount + 动画重启。

import { useEffect, useState } from 'react'

import { getCulture } from '../data/cultures'
import type { GameAction } from '../models/Battle'

interface Props {
  fighterName: string
  cultureName: string
  side: 'blue' | 'red'
  weaponName: string
  action: GameAction
  reasoning?: string
  /** bare = 无外层 border/gradient（用于嵌入到合并的日志面板顶部） */
  bare?: boolean
}

const ACTION_VERB: Record<GameAction['type'], string> = {
  move: '行 · 推进',
  attack: '战 · 出招',
  switch_weapon: '换 · 转手',
  rest: '息 · 调匀',
  surrender: '降 · 收剑',
  getup: '起 · 挣扎',
  reblance: '稳 · 立定',
}

export function ThoughtBubble({
  fighterName,
  cultureName,
  side,
  weaponName,
  action,
  reasoning,
  bare = false,
}: Props) {
  const culture = (() => {
    try {
      return getCulture(cultureName)
    } catch {
      return null
    }
  })()
  const flavor = culture?.flavor

  const fullText = reasoning ?? ''
  // 初值在 useState 里设置一次 —— remount 时（parent key 变化）自然重启。
  const [chars, setChars] = useState(fullText.length > 0 ? 1 : 0)

  useEffect(() => {
    if (!fullText) return
    const interval = window.setInterval(() => {
      setChars((c) => (c >= fullText.length ? c : c + 1))
    }, 38)
    return () => window.clearInterval(interval)
  }, [fullText])

  const sideAccent =
    side === 'blue'
      ? 'border-blue-700/80 from-blue-950/95 to-stone-950/95'
      : 'border-blood-700/80 from-stone-950/95 to-blood-950/95'
  const sideLabel =
    side === 'blue' ? 'bg-blue-700 text-blue-50' : 'bg-blood-700 text-parchment-100'

  const containerClass = bare
    ? `relative animate-[fade-in_180ms_ease-out] ${
        side === 'blue' ? 'border-blue-700/80' : 'border-blood-700/80'
      } border-l-2 pl-3`
    : `relative rounded-md border bg-gradient-to-br ${sideAccent} px-4 py-3 shadow-lg shadow-black/40 animate-[fade-in_180ms_ease-out]`

  return (
    <div className={containerClass}>
      <div className="flex items-baseline gap-2">
        <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] ${sideLabel}`}>
          {side === 'blue' ? '蓝' : '红'}
        </span>
        <span className="font-serif text-lg font-semibold tracking-wider text-bronze-400">
          {fighterName}
        </span>
        <span className="text-xs text-stone-500">· {cultureName}</span>
        {flavor && <span className="text-xs italic text-stone-600">「{flavor}」</span>}
        <span className="ml-auto text-xs text-stone-500">⚔ {weaponName}</span>
      </div>

      <div className="mt-1 text-[11px] uppercase tracking-[0.2em] text-bronze-400/80">
        {ACTION_VERB[action.type]}
      </div>

      {fullText && (
        <p className="mt-2 min-h-[1.5em] font-serif text-base leading-relaxed text-parchment-100">
          <span className="text-bronze-400">「</span>
          {fullText.slice(0, chars)}
          <span
            className={`ml-0.5 inline-block w-1.5 align-baseline bg-bronze-400 ${
              chars < fullText.length ? 'animate-pulse' : 'opacity-0'
            }`}
            style={{ height: '0.9em' }}
          />
          <span className="text-bronze-400">{chars >= fullText.length ? '」' : ''}</span>
        </p>
      )}
    </div>
  )
}
