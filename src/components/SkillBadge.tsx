import { useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { SKILLS } from '../data/skills'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'

interface Props {
  name: string
  size?: 'sm' | 'md'
  gifted?: boolean
}

const PIN_DELAY_MS = 900

export function SkillBadge({ name, size = 'sm', gifted = false }: Props) {
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const wrapRef = useRef<HTMLSpanElement | null>(null)
  const pinTimerRef = useRef<number | null>(null)
  const i18n = useI18n()
  const { t } = i18n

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
    pinTimerRef.current = window.setTimeout(() => setPinned(true), PIN_DELAY_MS)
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

  // 斜体小签：天赋技能金边金字，其余钴蓝底
  const base =
    'inline-block -skew-x-12 font-bold tracking-wide whitespace-nowrap cursor-help select-none'
  const sz = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm'
  const color = gifted
    ? 'bg-gold-400/12 text-gold-200 shadow-[inset_0_0_0_1px_rgba(245,184,46,.8)]'
    : 'bg-cobalt-500/22 text-[#dce6ff] shadow-[inset_0_0_0_1px_rgba(91,140,255,.55)]'
  const pinnedRing = pinned ? 'ring-1 ring-gold-400' : ''

  return (
    <span
      ref={wrapRef}
      className="relative inline-block"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <span className={`${base} ${sz} ${color} ${pinnedRing}`} onClick={handleClick}>
        <span className="inline-block skew-x-12">{i18n.skill(name)}</span>
      </span>
      {visible && skill && (
        <span
          role="tooltip"
          className="absolute bottom-full left-0 z-50 mb-1 w-56 border border-cobalt-500/60 bg-night-900/95 p-2.5 text-left text-xs font-normal normal-case tracking-normal text-stone-200 shadow-lg backdrop-blur-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-serif text-sm font-semibold text-bronze-400">
              {i18n.skill(skill.name)}
            </span>
            {gifted && (
              <span className="rounded-sm border border-bronze-400/60 px-1 text-[10px] text-bronze-400">
                {t('skill.gifted')}
              </span>
            )}
          </span>
          <span className="mt-1 block text-[11px] text-stone-400">
            {t('skill.trigger', { timing: i18n.timing(skill.timing), n: skill.chance })}
          </span>
          <span className="mt-1.5 block leading-relaxed text-stone-200">
            {t(`codex.skills.${skill.name}` as MessageKey)}
          </span>
          <span className="mt-1 block font-serif italic leading-relaxed text-stone-400">
            {t('codex.skill.quote', { text: i18n.skillDesc(skill.name) })}
          </span>
          {pinned && (
            <span className="mt-2 block text-[10px] text-stone-500">{t('skill.closeHint')}</span>
          )}
        </span>
      )}
    </span>
  )
}
