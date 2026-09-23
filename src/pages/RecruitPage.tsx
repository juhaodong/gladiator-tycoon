// 奴隶市场。两个进人的入口摆在同一张桌子上，逼玩家做选择。
//
//   摊位   四个看得见的人，明码标价，每天换一批
//   船货   300 金币盲抽一个，命运决定
//
// 为什么要并排：分成两个页面的话它们就不是一个决定了，玩家会「两个都点一遍」。
// 摆在一起，「今天这批天才要 1800，还是拿 300 赌六次」才成为一个问题。
//
// 摊位由 (ownerId, dayIndex) 推导，不落库 —— 同一天刷新一百次都是同一批人。
// 想换一批只有一个办法：收工，过一天。见 domain/progression/market.ts。

import { useMemo, useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { GAME_CONSTANTS } from '../data/constants'
import { getRare } from '../data/rares'
import { WEAPONS } from '../data/weapons'
import { marketStock, type MarketSlot } from '../domain/progression'
import type { LudusIssue } from '../domain/progression/roster'
import { useI18n, type I18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { barracksOf } from '../services/SaveService'
import { recruitService } from '../services'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

// 市场 / 招募闸门给出的原因。domain 同时产出中文 reasons 与结构化 issues，这里按 code 重新渲染；
// 不认识的 code 回落到中文原文。
const ISSUE_KEYS: Partial<Record<LudusIssue['code'], MessageKey>> = {
  'market.bought': 'recruit.issue.bought',
  'market.short': 'recruit.issue.short',
  'market.noBed': 'recruit.issue.noBed',
  'roster.over': 'recruit.issue.over',
  'roster.full': 'recruit.issue.full',
  'roster.gold': 'recruit.issue.gold',
}

function reasonTexts(
  i18n: I18n,
  check: { reasons: readonly string[]; issues?: readonly LudusIssue[] },
): string[] {
  return check.reasons.map((fallback, i) => {
    const issue = check.issues?.[i]
    const key = issue && ISSUE_KEYS[issue.code]
    return key ? i18n.t(key, issue.params) : fallback
  })
}

export function RecruitPage() {
  const save = useSaveStore((s) => s.save)
  const lastRecruit = useSaveStore((s) => s.lastRecruit)
  const recruit = useSaveStore((s) => s.recruit)
  const buyFromMarket = useSaveStore((s) => s.buyFromMarket)
  const clearLastRecruit = useSaveStore((s) => s.clearLastRecruit)
  const navigate = useUIStore((s) => s.navigate)
  const [busy, setBusy] = useState(false)
  const [inspect, setInspect] = useState<MarketSlot | null>(null)
  const i18n = useI18n()
  const { t } = i18n

  const stock = useMemo(
    () => (save ? marketStock(save.ownerId, save.manager.dayIndex) : []),
    [save],
  )

  if (!save) return null

  const { manager } = save
  const beds = barracksOf(save)
  const gate = recruitService.check(save)
  const bought = save.boughtMarketIds ?? []

  async function run(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[92rem] space-y-6 px-8 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => {
            clearLastRecruit()
            navigate('home')
          }}
          className="font-serif text-sm text-ink-300 hover:text-bronze-400"
        >
          {t('common.back')}
        </button>
        <div className="text-center">
          <h1 className="font-serif text-4xl tracking-[0.15em] text-bronze-400">
            {t('recruit.title')}
          </h1>
          <p className="mt-1 text-[11px] uppercase tracking-[0.4em] text-ink-300/70">
            {t('recruit.dayLine', { day: manager.dayIndex })}
          </p>
        </div>
        <div className="text-right font-serif text-sm tabular-nums text-ink-300">
          <div>
            {i18n.rich('recruit.gold', {
              gold: <span className="text-bronze-400">{manager.gold.toLocaleString()}</span>,
            })}
          </div>
          <div className={beds.full ? 'text-blood-400' : ''}>
            {t('recruit.beds', { free: beds.free, beds: beds.beds })}
          </div>
        </div>
      </header>

      {/* ── 摊位 ──────────────────────────────────── */}
      <section className="parchment rounded-sm px-6 py-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-xl text-ink-900">{t('recruit.stallTitle')}</h2>
          <p className="font-serif text-xs text-ink-500">{t('recruit.stallHint')}</p>
        </div>
        <div className="my-3 h-px bg-ink-900/15" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stock.map((slot) => {
            const rare = getRare(slot.fighter.rare)
            const check = recruitService.checkBuy(save, slot)
            const sold = bought.includes(slot.id)
            const reasons = reasonTexts(i18n, check)
            return (
              <div
                key={slot.id}
                className={`flex flex-col rounded-sm border p-3 transition ${
                  sold
                    ? 'border-ink-900/15 opacity-45'
                    : 'border-ink-900/25 hover:border-bronze-600'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setInspect(slot)}
                  className="text-left"
                  disabled={sold}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif text-lg text-ink-900">
                      {i18n.fullName(slot.fighter)}
                    </span>
                    <span
                      className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] ${rare.badgeClass}`}
                    >
                      {i18n.rare(slot.fighter.rare)}
                    </span>
                  </div>
                  <div className="text-xs text-blood-700">{i18n.nicknameQuoted(slot.fighter)}</div>
                  <div className="mt-0.5 text-xs text-ink-500">
                    {t('recruit.prefers', {
                      culture: i18n.culture(slot.fighter.cultureName),
                      weapon: i18n.weapon(WEAPONS[slot.fighter.preferredWeapon].name),
                    })}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {slot.fighter.skills.slice(0, 3).map((s) => (
                      <span
                        key={s}
                        className="rounded-sm border border-bronze-600/40 px-1.5 py-0.5 text-[11px] text-ink-700"
                      >
                        {i18n.skill(s)}
                      </span>
                    ))}
                  </div>
                  {/* 六维带头一个字的标签。光排六个数字是读不出来的 ——
                      哪个是体质哪个是意志，玩家没有义务背下顺序。 */}
                  <div className="mt-2 grid grid-cols-6 gap-px text-center">
                    {slot.fighter.properties.map((p, i) => (
                      <span key={i} className="bg-ink-900/5 py-1" title={i18n.property(i)}>
                        <span className="block text-[9px] leading-none text-ink-500">
                          {i18n.propertyShort(i)}
                        </span>
                        <span className="block text-[11px] leading-tight tabular-nums text-ink-900">
                          {p}
                        </span>
                      </span>
                    ))}
                  </div>
                </button>

                <div className="mt-3 flex items-end justify-between gap-2 border-t border-ink-900/10 pt-2">
                  <span className="font-serif text-xl tabular-nums text-ink-900">
                    {slot.price.toLocaleString()}
                    <span className="ml-0.5 text-xs text-ink-500">g</span>
                  </span>
                  {sold ? (
                    <span className="stamp px-2 py-0.5 text-[11px]">{t('recruit.sold')}</span>
                  ) : (
                    <Button
                      className="px-3 py-1 text-sm"
                      disabled={!check.ok || busy}
                      title={reasons.join(t('recruit.reasonSep'))}
                      onClick={() => void run(() => buyFromMarket(slot))}
                    >
                      {t('recruit.buy')}
                    </Button>
                  )}
                </div>
                {!check.ok && !sold && (
                  <p className="mt-1 text-[11px] text-blood-700">{reasons[0]}</p>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* ── 船货（盲抽） ──────────────────────────── */}
      <section className="tablet flex flex-col items-center gap-3 rounded-sm px-6 py-6 text-center sm:flex-row sm:justify-between sm:text-left">
        <div>
          <h2 className="font-serif text-xl text-parchment-100">{t('recruit.shipTitle')}</h2>
          <p className="mt-1 max-w-xl font-serif text-sm leading-6 text-ink-300">
            {t('recruit.shipBody', { cost: GAME_CONSTANTS.RECRUIT_COST })}
            <span className="text-ink-500">{t('recruit.shipNote')}</span>
          </p>
        </div>
        <div className="shrink-0 text-center">
          <Button disabled={!gate.ok || busy} onClick={() => void run(recruit)}>
            {busy ? t('recruit.busy') : t('recruit.pull', { cost: GAME_CONSTANTS.RECRUIT_COST })}
          </Button>
          {!gate.ok && (
            <p className="mt-1.5 text-[11px] text-blood-400">{reasonTexts(i18n, gate)[0]}</p>
          )}
        </div>
      </section>

      {/* ── 刚进门的人 ───────────────────────────── */}
      {lastRecruit && (
        <section className="parchment rounded-sm px-6 py-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-xl text-ink-900">{t('recruit.newTitle')}</h2>
            <button
              onClick={clearLastRecruit}
              className="font-serif text-xs text-ink-500 underline decoration-dotted"
            >
              {t('recruit.collapse')}
            </button>
          </div>
          <div className="my-3 h-px bg-ink-900/15" />
          <div className="grid gap-4 md:grid-cols-2">
            <FighterCard fighter={lastRecruit} />
            <p className="whitespace-pre-line font-serif text-sm leading-7 text-ink-700">
              {i18n.story(lastRecruit)}
            </p>
          </div>
        </section>
      )}

      {/* ── 细看 ─────────────────────────────────── */}
      {inspect && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
          onClick={() => setInspect(null)}
        >
          <div
            className="parchment max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-sm px-7 py-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-2xl text-ink-900">{i18n.fullName(inspect.fighter)}</h2>
              <span className="font-serif text-xl tabular-nums text-ink-900">
                {inspect.price.toLocaleString()} g
              </span>
            </div>
            <div className="my-3 h-px bg-ink-900/15" />
            <div className="grid gap-4 md:grid-cols-2">
              <FighterCard fighter={inspect.fighter} />
              <p className="whitespace-pre-line font-serif text-sm leading-7 text-ink-700">
                {i18n.story(inspect.fighter)}
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setInspect(null)}>
                {t('recruit.lookMore')}
              </Button>
              <Button
                disabled={!recruitService.checkBuy(save, inspect).ok || busy}
                onClick={() =>
                  void run(async () => {
                    await buyFromMarket(inspect)
                    setInspect(null)
                  })
                }
              >
                {t('recruit.buyFor', { price: inspect.price.toLocaleString() })}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
