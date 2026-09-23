// 讣告。docs/06-progression.md §4.3「死亡的仪式感」。
//
// 永久死亡是这个游戏的招牌机制，可它此前是无声的 —— 人直接从名册上消失。
// 这封信是唯一一处让玩家停下来看一眼「我培养的这个人是谁」的地方，
// 所以它排成一张羊皮纸信笺，不是一个 toast。

import { FUNERAL } from '../data/progression'
import { useI18n } from '../hooks/useI18n'
import { ludusText } from '../i18n/glossary/ludus'
import { fighterRecord } from '../models/Fighter'
import type { FallenFighter } from '../models/Battle'
import { Button } from './Button'

interface Props {
  fallen: FallenFighter
  /** 同一场里还有几个人在排队等着被送走 */
  remaining: number
  /**
   * 按当前界面语言重新叙述的「致命一击」。存档里的 fatalLine 是中文纪事；
   * 战斗页手里有事件流，可以重讲一遍，其他入口（远征、主页队列）没有就不传。
   */
  fatalLine?: string
  canAffordFuneral: boolean
  onFuneral(): void
  onDismiss(): void
}

export function DeathLetterModal({
  fallen,
  remaining,
  fatalLine,
  canAffordFuneral,
  onFuneral,
  onDismiss,
}: Props) {
  const i18n = useI18n()
  const { t } = i18n
  const f = fallen.fighter
  const record = fighterRecord(f)
  const zh = i18n.locale === 'zh'

  // 存下来的 fatalLine 是中文：远征的死讯按原句查远征译名表；
  // 战斗纪事没有重讲版本（非战斗页入口）时，读不懂就退回一句通用的
  const stored = fallen.fatalLine
    ? ludusText(i18n.locale, 'expedition', fallen.fatalLine, fallen.fatalLine, 'deathLine')
    : undefined
  const storedLine = stored && (zh || !CJK.test(stored)) ? stored : undefined
  const savedLocal = i18n.locale === 'zh' ? undefined : fallen.fatalLines?.[i18n.locale]
  const endLine = fatalLine ?? savedLocal ?? storedLine ?? t('deathLetter.unwitnessed')
  // 生平：中文直接用三段原文；其他语言用 glossary 拼好的完整身世
  const bio = zh
    ? [f.childHood.describe, f.adultHood.describe, f.chase.describe]
    : i18n.story(f).split('\n')

  // 最强的一项属性 —— 墓志铭里提一句他最拿得出手的地方
  const topStatIdx = f.properties.reduce((best, v, i, arr) => (v > arr[best] ? i : best), 0)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/90 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-xl overflow-hidden rounded-sm bg-parchment-100 shadow-2xl shadow-black/80">
        {/* 羊皮纸上下焦边 */}
        <div className="h-1.5 bg-gradient-to-r from-blood-700 via-blood-600 to-blood-700" />

        <div className="px-8 py-7 text-stone-900">
          <div className="text-center">
            <div className="text-[10px] uppercase tracking-[0.4em] text-stone-500">IN MEMORIAM</div>
            <h2 className="mt-2 font-serif text-3xl font-semibold tracking-wide">
              {i18n.fullName(f)}
            </h2>
            <div className="mt-1 text-xs text-stone-600">
              {t('deathLetter.meta', {
                culture: i18n.culture(f.cultureName),
                rare: i18n.rare(f.rare),
                gender: i18n.gender(f.gender),
                joined: f.recruitedAt,
                died: fallen.dayIndex,
              })}
            </div>
          </div>

          <div className="my-5 h-px bg-stone-900/15" />

          {/* 生平 */}
          <div className="space-y-1.5 font-serif text-sm leading-6 text-stone-800">
            {bio.map((line, i) => (
              <p key={i} className={i === bio.length - 1 && bio.length > 1 ? 'text-stone-600' : ''}>
                {line}
              </p>
            ))}
          </div>

          {/* 履历数字 */}
          <div className="mt-5 grid grid-cols-4 gap-2 rounded-sm bg-stone-900/5 px-3 py-2.5 text-center">
            <Fact
              label={t('deathLetter.fights')}
              value={t('deathLetter.times', { n: record.fights })}
            />
            <Fact
              label={t('deathLetter.wins')}
              value={t('deathLetter.times', { n: record.wins })}
            />
            <Fact
              label={t('deathLetter.earned')}
              value={t('deathLetter.goldG', { n: record.goldEarned })}
            />
            <Fact
              label={t('deathLetter.best')}
              value={`${zh ? i18n.property(topStatIdx) : i18n.propertyShort(topStatIdx)} ${f.properties[topStatIdx]}`}
            />
          </div>
          <div className="mt-1.5 text-center text-[10px] text-stone-500">
            {t('deathLetter.usual', { prof: i18n.proficiency(f.preferredWeapon) })}
          </div>

          {/* 死因 */}
          <div className="mt-5 border-l-2 border-blood-700/50 bg-blood-700/5 py-2 pl-3">
            <div className="text-[10px] uppercase tracking-widest text-stone-500">
              {t('deathLetter.end')}
            </div>
            <p className="mt-1 font-serif text-sm leading-6 text-stone-800">{endLine}</p>
            {fallen.killerName && (
              <p className="mt-1 text-xs text-stone-600">
                {t('deathLetter.execution', { name: i18n.givenName(fallen.killerName) })}
                {fallen.weapon && ` · ${i18n.weapon(fallen.weapon)}`}
                {fallen.skillName && ` · ${i18n.skill(fallen.skillName)}`}
              </p>
            )}
          </div>

          {/* 送别 */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-[11px] leading-4 text-stone-600">
              {canAffordFuneral ? (
                <>
                  {t('deathLetter.funeralLine1', {
                    gold: FUNERAL.goldCost,
                    goods: FUNERAL.lifestockCost,
                  })}
                  <br />
                  {t('deathLetter.funeralLine2', { n: FUNERAL.audienceGain })}
                </>
              ) : (
                <>
                  {t('deathLetter.poorLine1', {
                    gold: FUNERAL.goldCost,
                    goods: FUNERAL.lifestockCost,
                  })}
                  <br />
                  {t('deathLetter.poorLine2')}
                </>
              )}
            </p>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={onDismiss}
                className="rounded-sm px-3 py-2 text-xs text-stone-600 underline underline-offset-2 hover:text-stone-900"
              >
                {t('deathLetter.dismiss')}
              </button>
              <Button onClick={onFuneral} disabled={!canAffordFuneral}>
                {t('deathLetter.funeral')}
              </Button>
            </div>
          </div>

          {remaining > 0 && (
            <div className="mt-3 text-center text-[10px] text-stone-500">
              {t('deathLetter.remaining', { n: remaining })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const CJK = /[\u4e00-\u9fff]/

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[9px] tracking-wider text-stone-500">{label}</div>
      <div className="font-serif text-sm tabular-nums text-stone-900">{value}</div>
    </div>
  )
}
