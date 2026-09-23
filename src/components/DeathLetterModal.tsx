// 讣告。docs/06-progression.md §4.3「死亡的仪式感」。
//
// 永久死亡是这个游戏的招牌机制，可它此前是无声的 —— 人直接从名册上消失。
// 这封信是唯一一处让玩家停下来看一眼「我培养的这个人是谁」的地方，
// 所以它排成一张羊皮纸信笺，不是一个 toast。

import { PROFICIENCY_NAMES } from '../data/proficiencies'
import { PROPERTY_NAMES } from '../data/properties'
import { FUNERAL } from '../data/progression'
import { fighterRecord } from '../models/Fighter'
import type { FallenFighter } from '../models/Battle'
import { Button } from './Button'

interface Props {
  fallen: FallenFighter
  /** 同一场里还有几个人在排队等着被送走 */
  remaining: number
  canAffordFuneral: boolean
  onFuneral(): void
  onDismiss(): void
}

export function DeathLetterModal({
  fallen,
  remaining,
  canAffordFuneral,
  onFuneral,
  onDismiss,
}: Props) {
  const f = fallen.fighter
  const record = fighterRecord(f)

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
              {f.name}·{f.familyName}
            </h2>
            <div className="mt-1 text-xs text-stone-600">
              {f.cultureName} · {f.rare} · {f.gender === '她' ? '她' : '他'} · 第 {f.recruitedAt}{' '}
              日入册，第 {fallen.dayIndex} 日殁
            </div>
          </div>

          <div className="my-5 h-px bg-stone-900/15" />

          {/* 生平 */}
          <div className="space-y-1.5 font-serif text-sm leading-6 text-stone-800">
            <p>{f.childHood.describe}</p>
            <p>{f.adultHood.describe}</p>
            <p className="text-stone-600">{f.chase.describe}</p>
          </div>

          {/* 履历数字 */}
          <div className="mt-5 grid grid-cols-4 gap-2 rounded-sm bg-stone-900/5 px-3 py-2.5 text-center">
            <Fact label="出战" value={`${record.fights} 场`} />
            <Fact label="胜" value={`${record.wins} 场`} />
            <Fact label="挣得" value={`${record.goldEarned} g`} />
            <Fact
              label="最强"
              value={`${PROPERTY_NAMES[topStatIdx]} ${f.properties[topStatIdx]}`}
            />
          </div>
          <div className="mt-1.5 text-center text-[10px] text-stone-500">
            惯用 {PROFICIENCY_NAMES[f.preferredWeapon]}
          </div>

          {/* 死因 */}
          <div className="mt-5 border-l-2 border-blood-700/50 bg-blood-700/5 py-2 pl-3">
            <div className="text-[10px] uppercase tracking-widest text-stone-500">终局</div>
            <p className="mt-1 font-serif text-sm leading-6 text-stone-800">
              {fallen.fatalLine ?? '倒在沙地上，没人看清是哪一下。'}
            </p>
            {fallen.killerName && (
              <p className="mt-1 text-xs text-stone-600">
                execution：{fallen.killerName}
                {fallen.weapon && ` · ${fallen.weapon}`}
                {fallen.skillName && ` · ${fallen.skillName}`}
              </p>
            )}
          </div>

          {/* 送别 */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <p className="text-[11px] leading-4 text-stone-600">
              {canAffordFuneral ? (
                <>
                  一场体面的葬礼要 {FUNERAL.goldCost} 金币、{FUNERAL.lifestockCost} 生活用品，
                  <br />
                  换城里人记得你善待手下（观众 +{FUNERAL.audienceGain}）。
                </>
              ) : (
                <>
                  你付不起 {FUNERAL.goldCost} 金币和 {FUNERAL.lifestockCost} 生活用品。
                  <br />
                  只能让人把 ta 抬走。
                </>
              )}
            </p>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={onDismiss}
                className="rounded-sm px-3 py-2 text-xs text-stone-600 underline underline-offset-2 hover:text-stone-900"
              >
                草草处理
              </button>
              <Button onClick={onFuneral} disabled={!canAffordFuneral}>
                办一场葬礼
              </Button>
            </div>
          </div>

          {remaining > 0 && (
            <div className="mt-3 text-center text-[10px] text-stone-500">
              今日还有 {remaining} 位要送
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[9px] tracking-wider text-stone-500">{label}</div>
      <div className="font-serif text-sm tabular-nums text-stone-900">{value}</div>
    </div>
  )
}
