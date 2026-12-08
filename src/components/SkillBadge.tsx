// 技能 / 天赋小签。电脑悬停、手机点按都会弹出说明（InfoTip，挂在 body 上，不会被卡片切角裁掉）。
// 说明文字和百科共用 i18n/messages/codex.ts。

import { SKILLS, type SkillDef } from '../data/skills'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { InfoTip } from './ui/InfoTip'

interface Props {
  name: string
  size?: 'sm' | 'md'
  gifted?: boolean
}

// 斜体小签：出身自带的金边金字，其余钴蓝底
const BASE = 'inline-block -skew-x-12 font-bold tracking-wide whitespace-nowrap select-none'
const SIZE = { sm: 'px-2 py-0.5 text-xs', md: 'px-2.5 py-1 text-sm' } as const

export function SkillBadge({ name, size = 'sm', gifted = false }: Props) {
  const i18n = useI18n()
  const skill = SKILLS.find((s) => s.name === name)
  const color = gifted
    ? 'bg-gold-400/12 text-gold-200 shadow-[inset_0_0_0_1px_rgba(245,184,46,.8)]'
    : 'bg-cobalt-500/22 text-[#dce6ff] shadow-[inset_0_0_0_1px_rgba(91,140,255,.55)]'
  const badge = (
    <span className={`${BASE} ${SIZE[size]} ${color}`}>
      <span className="inline-block skew-x-12">{i18n.skill(name)}</span>
    </span>
  )
  if (!skill) return badge

  return <InfoTip content={<SkillTip skill={skill} gifted={gifted} />}>{badge}</InfoTip>
}

function SkillTip({ skill: s, gifted }: { skill: SkillDef; gifted: boolean }) {
  const i18n = useI18n()
  const { t } = i18n
  return (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-base font-black text-gold-200">{i18n.skill(s.name)}</span>
        {gifted && (
          <span className="border border-gold-400/60 px-1.5 text-xs text-gold-400">
            {t('skill.gifted')}
          </span>
        )}
      </span>
      <span className="mt-0.5 block text-[13px] text-cobalt-300">
        {s.chance >= 100
          ? `${i18n.timing(s.timing)} · ${t('codex.skill.always')}`
          : t('codex.skill.trigger', { timing: i18n.timing(s.timing), n: s.chance })}
      </span>
      <span className="mt-1.5 block text-sm leading-relaxed text-ink-900">
        {t(`codex.skills.${s.name}` as MessageKey)}
      </span>
      <span className="mt-1 block font-serif text-[13px] italic leading-relaxed text-ink-500">
        {t('codex.skill.quote', { text: i18n.skillDesc(s.name) })}
      </span>
    </>
  )
}

/** 天赋（性格词条）小签。天赋没有数值效果，弹框说明它只影响 AI 指挥时的性格。 */
export function TalentBadge({ name }: { name: string }) {
  const i18n = useI18n()
  const { t } = i18n
  return (
    <InfoTip
      content={
        <>
          <span className="block text-base font-black text-gold-200">{i18n.talent(name)}</span>
          <span className="mt-1 block text-sm leading-relaxed text-ink-900">
            {t('codex.talentTip')}
          </span>
        </>
      }
    >
      <span className="inline-block whitespace-nowrap border-b border-dotted border-ink-500/70 text-[13px] text-ink-700 hover:text-white">
        {i18n.talent(name)}
      </span>
    </InfoTip>
  )
}

/** 行文里的技能名（不画成小签）：虚线下划线，悬停 / 点按出同样的说明。不认识的名字原样显示。 */
export function SkillTipText({ name }: { name: string }) {
  const i18n = useI18n()
  const skill = SKILLS.find((s) => s.name === name)
  if (!skill) return <>{i18n.skill(name)}</>
  return (
    <InfoTip content={<SkillTip skill={skill} gifted={false} />}>
      <span className="border-b border-dotted border-current">{i18n.skill(name)}</span>
    </InfoTip>
  )
}
