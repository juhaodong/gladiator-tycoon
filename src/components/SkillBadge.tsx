import { useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { SKILLS, type SkillTiming } from '../data/skills'

interface Props {
  name: string
  size?: 'sm' | 'md'
  gifted?: boolean
}

const TIMING_LABEL: Record<SkillTiming, string> = {
  Initial: '战斗开局',
  Rest: '休整间歇',
  BeforeHit: '出手前',
  Hitted: '命中后',
  GetHitted: '被命中后',
  Blocked: '格挡成功',
  GetBlocked: '被格挡',
  NotHitted: '未命中',
  Dogded: '闪避成功',
  NearDeath: '濒死',
  Moving: '移动时',
}

const PIN_DELAY_MS = 900

export function SkillBadge({ name, size = 'sm', gifted = false }: Props) {
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const wrapRef = useRef<HTMLSpanElement | null>(null)
  const pinTimerRef = useRef<number | null>(null)

  const skill = SKILLS.find((s) => s.name === name)
  const visible = hovered || pinned

  useEffect(() => {
    if (!pinned) return
    const onDocPointer = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false)
      }
    }
    document.addEventListener('pointerdown', onDocPointer)
    return () => document.removeEventListener('pointerdown', onDocPointer)
  }, [pinned])

  useEffect(
    () => () => {
      if (pinTimerRef.current !== null) clearTimeout(pinTimerRef.current)
    },
    [],
  )

  const handleEnter = () => {
    setHovered(true)
    if (pinTimerRef.current !== null) clearTimeout(pinTimerRef.current)
    pinTimerRef.current = window.setTimeout(
      () => setPinned(true),
      PIN_DELAY_MS,
    )
  }

  const handleLeave = () => {
    setHovered(false)
    if (pinTimerRef.current !== null) {
      clearTimeout(pinTimerRef.current)
      pinTimerRef.current = null
    }
  }

  const handleClick = (e: ReactMouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    setPinned((p) => !p)
  }

  const base =
    'inline-block rounded-sm border font-medium tracking-wide whitespace-nowrap cursor-help select-none'
  const sz =
    size === 'sm' ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1 text-sm'
  const color = gifted
    ? 'border-bronze-400 bg-bronze-600/30 text-bronze-400'
    : 'border-stone-600 bg-stone-800 text-stone-200'
  const pinnedRing = pinned ? 'ring-1 ring-bronze-400' : ''

  return (
    <span
      ref={wrapRef}
      className="relative inline-block"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <span
        className={`${base} ${sz} ${color} ${pinnedRing}`}
        onClick={handleClick}
      >
        {name}
      </span>
      {visible && skill && (
        <span
          role="tooltip"
          className="absolute bottom-full left-0 z-50 mb-1 w-56 rounded-md border border-stone-600 bg-stone-900/95 p-2.5 text-left text-xs font-normal normal-case tracking-normal text-stone-200 shadow-lg backdrop-blur-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-serif text-sm font-semibold text-bronze-400">
              {skill.name}
            </span>
            {gifted && (
              <span className="rounded-sm border border-bronze-400/60 px-1 text-[10px] text-bronze-400">
                天赋
              </span>
            )}
          </span>
          <span className="mt-1 block text-[11px] text-stone-400">
            {TIMING_LABEL[skill.timing]} · 触发 {skill.chance}%
          </span>
          <span className="mt-1.5 block leading-relaxed text-stone-200">
            {skill.description}
          </span>
          {pinned && (
            <span className="mt-2 block text-[10px] text-stone-500">
              点击图标或别处关闭
            </span>
          )}
        </span>
      )}
    </span>
  )
}
