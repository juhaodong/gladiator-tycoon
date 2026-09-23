// 庄园。城外的地，生活用品的唯一产地。
//
// 这个对话框只需要回答一个问题：**值不值得投。**
// 所以主角是「每天省下多少」和「几天回本」，不是「产出 25 份」——
// 玩家心里的单位是金币，不是用品。

import { LIFESTOCK_PRICE } from '../data/debt'
import { ESTATE_TIERS } from '../data/estate'
import { estateState, quoteEstate } from '../domain/progression'
import { Button } from './Button'

interface Props {
  tier: number | undefined
  gold: number
  onUpgrade: () => void
  onClose: () => void
}

export function EstateDialog({ tier, gold, onUpgrade, onClose }: Props) {
  const st = estateState(tier)
  const q = quoteEstate(tier, gold)

  return (
    <div
      className="absolute inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="parchment max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 bg-gradient-to-r from-bronze-600 via-bronze-400 to-bronze-600" />
        <div className="px-7 py-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl text-ink-900">{st.def.name}</h2>
            <span className="font-serif text-sm text-ink-500">城外的地</span>
          </div>
          <p className="mt-1.5 font-serif text-sm leading-6 text-ink-700">{st.def.blurb}</p>

          <div className="my-4 h-px bg-ink-900/15" />

          {st.tier === 0 ? (
            <p className="font-serif text-sm leading-7 text-ink-700">
              你现在一粒粮食都得买 —— 而且是按
              <span className="text-blood-700"> 应急价 {LIFESTOCK_PRICE} 金币一份 </span>
              买。自己种要便宜得多。
            </p>
          ) : (
            <dl className="space-y-1 font-serif text-sm tabular-nums text-ink-700">
              <Row label="每日出产" value={`${st.lifestock} 生活用品`} />
              <Row label="每日开销" value={`${st.gold} 金币`} />
              <Row
                label="折合"
                value={`${st.goldPerUnit.toFixed(1)} 金币/份`}
                note={`应急采购要 ${LIFESTOCK_PRICE}`}
              />
            </dl>
          )}

          {/* ── 各档一览 ─────────────────────────── */}
          <div className="mt-5">
            <div className="text-[10px] tracking-widest text-ink-500">田产的路</div>
            <ul className="mt-1.5 space-y-1">
              {ESTATE_TIERS.map((t, i) => (
                <li
                  key={t.name}
                  className={`flex items-baseline justify-between rounded-sm px-2 py-1 font-serif text-sm tabular-nums ${
                    i === st.tier
                      ? 'bg-bronze-600/15 text-ink-900'
                      : i < st.tier
                        ? 'text-ink-500 line-through'
                        : 'text-ink-700'
                  }`}
                >
                  <span>{t.name}</span>
                  <span className="text-xs">
                    {t.lifestock > 0 ? `+${t.lifestock} 用品 · ${t.gold} 金币` : '什么也没有'}
                    {i > st.tier && <span className="ml-2 text-ink-500">建 {t.cost}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* ── 值不值得投 ───────────────────────── */}
          {q.next && (
            <div className="mt-5 border-l-4 border-bronze-600 bg-bronze-600/10 py-2.5 pl-4">
              <div className="font-serif text-sm text-ink-900">建「{q.next.name}」</div>
              <p className="mt-0.5 font-serif text-sm leading-6 text-ink-700">
                每天省下 <span className="tabular-nums">{q.savesPerDay}</span> 金币
                {q.paybackDays !== undefined && (
                  <>
                    ，<span className="tabular-nums">{q.paybackDays}</span> 天回本
                  </>
                )}
                。<span className="text-ink-500">（按「否则要按应急价买这些粮」算。）</span>
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between">
            <span className="font-serif text-sm tabular-nums text-ink-500">
              手头 {gold.toLocaleString()} 金币
            </span>
            <div className="flex gap-3">
              <Button variant="ghost" onClick={onClose}>
                合上
              </Button>
              {q.next && (
                <Button disabled={!q.ok} onClick={onUpgrade} title={q.reason}>
                  {q.ok ? `建 ${q.next.name} · ${q.cost} g` : q.reason}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd className="text-ink-900">
        {value}
        {note && <span className="ml-2 text-xs text-ink-500">{note}</span>}
      </dd>
    </div>
  )
}
