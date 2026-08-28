// 看台条：到场人数 + 气氛槽 + 最新一句观众反应。
// 挂在战斗页顶上 —— 观众是这场演出的第三个角色，不能只在结算时才出现。

import { REACTION_STYLES, moodBand } from '../data/audience'
import type { ReactionKind } from '../data/audience'

export interface CrowdLine {
  index: number
  kind: ReactionKind
  text: string
}

interface Props {
  attendance: number
  mood: number
  /** 最近几条反应，最后一条是最新的 */
  recent: readonly CrowdLine[]
  hosted: boolean
  ticketName: string
  peakMood?: number
}

export function CrowdMeter({ attendance, mood, recent, hosted, ticketName, peakMood }: Props) {
  const band = moodBand(mood)
  const latest = recent[recent.length - 1]
  const style = latest ? REACTION_STYLES[latest.kind] : null

  return (
    <div className="w-[26rem] rounded-sm border border-bronze-600/30 bg-sand-950/85 px-3 py-2 backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <div className="flex items-baseline gap-1.5">
          <span className="font-serif text-lg tabular-nums text-parchment-100">
            {attendance.toLocaleString()}
          </span>
          <span className="text-[10px] text-ink-300/80">人在看</span>
        </div>

        <div className="relative h-1.5 flex-1 overflow-hidden rounded-sm bg-black/60">
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-500 ${band.bar}`}
            style={{ width: `${Math.max(2, mood)}%` }}
          />
          {peakMood !== undefined && (
            <div
              className="absolute inset-y-0 w-px bg-parchment-200/70"
              style={{ left: `${Math.min(99, peakMood)}%` }}
              title={`最高气氛 ${Math.round(peakMood)}`}
            />
          )}
        </div>
        <span className={`w-8 shrink-0 text-center text-[11px] ${band.cls}`}>{band.label}</span>
      </div>

      {/* 看台剪影 —— 气氛越高，站起来挥手的人越多 */}
      <CrowdSilhouette mood={mood} />

      <div className="mt-1 min-h-[16px] text-left text-[11px] leading-4">
        {latest && style ? (
          <div key={latest.index} className={`animate-[fade-in_260ms_ease-out] ${style.cls}`}>
            <span className="mr-1">{style.icon}</span>
            {latest.text}
          </div>
        ) : (
          <span className="text-ink-300/60">
            {hosted ? `自办 · ${ticketName}` : '客场'} · 观众陆续入场……
          </span>
        )}
      </div>
    </div>
  )
}

const HEADS = 40

/** 看台剪影：气氛越高，站起来挥手的人越多（纯 CSS，避免 SVG 拉伸变形） */
function CrowdSilhouette({ mood }: { mood: number }) {
  const excitedCount = Math.round((mood / 100) * HEADS)
  return (
    <div className="mt-1.5 flex h-3 items-end justify-between gap-px overflow-hidden">
      {Array.from({ length: HEADS }, (_, i) => {
        // 用下标散列决定"哪些人先站起来"，避免整齐划一
        const up = (i * 37) % HEADS < excitedCount
        return (
          <span
            key={i}
            className={`h-1 w-1 shrink-0 rounded-full transition-all duration-500 ${
              up ? '-translate-y-1 bg-bronze-400 opacity-95' : 'bg-ink-500 opacity-50'
            }`}
          />
        )
      })}
    </div>
  )
}
