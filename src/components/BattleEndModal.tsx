// 战报。一场打完之后落在桌上的那张纸。
//
// 这是整个循环的兑现时刻 —— 之前它是一块深色面板，和讣告、简报、
// 设施对话框都不是一套语言，读起来也平。现在跟其余「被人书写的物件」
// 统一走羊皮纸，纸落下、章盖上，赢的钱用大字写。

import { useEffect } from 'react'

import { moodBand } from '../data/audience'
import { socialStatusTitle, type BattleSettlement } from '../domain/progression'
import { useI18n, type I18n } from '../hooks/useI18n'
import { arenaText, settlementLineText, statusTitle } from '../i18n/glossary/arena'
import type { BattleResult, Side } from '../models/Battle'
import { Button } from './Button'

interface SimpleFighter {
  id: string
  name: string
  cultureName: string
  rare: string
  hp: number
  maxHp: number
  alive: boolean
  surrendered: boolean
}

interface Props {
  open: boolean
  winner: BattleResult['winner']
  mvpName?: string
  blue: readonly SimpleFighter[]
  red: readonly SimpleFighter[]
  totalRounds: number
  totalTurns: number
  deaths: number
  injured: number
  enemyLastLine?: string
  enemyLineFighter?: SimpleFighter
  settlement?: BattleSettlement
  statusUp?: number
  /** 分享这一场（存一份公开回放，给链接） */
  share?: {
    state: 'idle' | 'busy' | 'copied' | 'shared' | 'ready' | 'failed'
    url?: string
    onShare(): void
  }
  /** 翻看整场纪事（直播时右边的字来不及读） */
  onLog?(): void
  /** 别人分享来的回放：「回院子」换成「我也去开一座」 */
  viewOnly?: boolean
  onClose(): void
  onReplay(): void
}

export function BattleEndModal({
  open,
  winner,
  mvpName,
  blue,
  red,
  totalRounds,
  totalTurns,
  deaths,
  injured,
  enemyLastLine,
  enemyLineFighter,
  settlement,
  statusUp,
  share,
  onLog,
  viewOnly,
  onClose,
  onReplay,
}: Props) {
  const i18n = useI18n()
  const { t, locale } = i18n
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const won = winner === 'blue'
  const drew = winner === 'draw'
  const verdict = drew ? t('battleEnd.draw') : won ? t('battleEnd.win') : t('battleEnd.lose')
  const stamp = drew
    ? t('battleEnd.stampDraw')
    : won
      ? t('battleEnd.stampWin')
      : t('battleEnd.stampLose')
  // 结算明细与地位头衔由经营主界面区域的 domain 产出，翻译也归那边
  const titleText =
    statusUp === undefined ? '' : statusTitle(locale, statusUp, socialStatusTitle(statusUp))

  return (
    <div
      className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-sand-950/85 px-4 py-8 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <div
        className="parchment cut-card relative w-full max-w-2xl overflow-hidden [--cut:22px]"
        style={{ animation: 'report-drop 340ms cubic-bezier(.2,.8,.3,1) both' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`h-1.5 ${
            won
              ? 'bg-gradient-to-r from-cobalt-500 via-gold-400 to-cobalt-500'
              : 'bg-gradient-to-r from-verm-700 via-verm-500 to-verm-700'
          }`}
        />

        {/* 盖章 */}
        <div
          className={`pointer-events-none absolute right-7 top-16 grid h-24 w-24 rotate-[-12deg] place-items-center rounded-full border-4 text-4xl font-black ${
            won
              ? 'border-gold-400 text-gold-400 shadow-[0_0_24px_rgba(240,200,110,.35)]'
              : 'border-verm-500 text-verm-500'
          }`}
          style={{ animation: 'stamp-slam 520ms 260ms cubic-bezier(.2,.9,.3,1) both' }}
        >
          {stamp}
        </div>

        <div className="px-9 pb-7 pt-8">
          {/* 判决 */}
          <div className="text-center">
            <div
              className={`kicker text-sm ${won ? 'text-gold-400' : drew ? 'text-ink-500' : 'text-verm-300'}`}
            >
              {drew ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT'}
            </div>
            <h2
              className={`title-hero mt-1 text-5xl ${
                locale === 'zh' ? 'tracking-[0.22em]' : 'tracking-[0.12em]'
              } ${won ? 'text-parchment-50 drop-shadow-[0_0_18px_rgba(47,107,255,.6)]' : drew ? 'text-ink-700' : 'text-verm-300'}`}
            >
              {verdict}
            </h2>
            <div className="mx-auto mt-4 flex max-w-xs items-center gap-3">
              <span className="h-px flex-1 bg-ink-900/25" />
              <span className="text-[13px] tabular-nums tracking-widest text-ink-500">
                {t('battleEnd.roundsTurns', { rounds: totalRounds, turns: totalTurns })}
              </span>
              <span className="h-px flex-1 bg-ink-900/25" />
            </div>
            {mvpName && (
              <div className="mt-3 inline-flex items-center gap-2 cut border border-gold-400/50 bg-gold-400/10 px-4 py-1 [--cut:8px]">
                <span className="text-[12px] uppercase tracking-[0.25em] text-ink-500">
                  {t('battleEnd.mvp')}
                </span>
                <span className="text-base font-bold text-gold-400">{mvpName}</span>
              </div>
            )}
          </div>

          {/* 战利品 —— 这一场到底赚了多少，用大字写 */}
          {settlement && (
            <div
              className="mt-7 border-y-2 border-double border-ink-900/25 py-4"
              style={{ animation: 'tally-in 300ms 200ms both' }}
            >
              <div className="flex items-end justify-between gap-6">
                <div>
                  <div className="text-[12px] uppercase tracking-[0.3em] text-ink-500">
                    {t('battleEnd.settlement')}
                  </div>
                  <ul className="mt-1.5 space-y-0.5 text-xs text-ink-700">
                    {settlement.lines.map((l, i) => (
                      <li key={i} className="flex gap-4 tabular-nums">
                        <span className="min-w-24">{settlementLineText(locale, l)}</span>
                        {l.gold !== undefined && l.gold !== 0 && (
                          <span className={l.gold > 0 ? '' : 'text-blood-700'}>
                            {t('battleEnd.gold', { n: `${l.gold > 0 ? '+' : ''}${l.gold}` })}
                          </span>
                        )}
                        {l.prestige !== undefined && l.prestige !== 0 && (
                          <span className={l.prestige > 0 ? '' : 'text-blood-700'}>
                            {t('battleEnd.prestige', {
                              n: `${l.prestige > 0 ? '+' : ''}${l.prestige}`,
                            })}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="shrink-0 text-right">
                  <div
                    className={`num text-5xl leading-none ${
                      settlement.gold > 0 ? 'text-gold-400' : 'text-ink-300'
                    }`}
                  >
                    {settlement.gold > 0 ? '+' : ''}
                    {settlement.gold.toLocaleString()}
                    <span className="ml-1 text-base text-ink-500">{t('battleEnd.goldUnit')}</span>
                  </div>
                  <div
                    className={`mt-1 text-sm tabular-nums ${
                      settlement.prestige > 0
                        ? 'text-bronze-600'
                        : settlement.prestige < 0
                          ? 'text-blood-700'
                          : 'text-ink-300'
                    }`}
                  >
                    {t('battleEnd.prestige', {
                      n: `${settlement.prestige > 0 ? '+' : ''}${settlement.prestige}`,
                    })}
                  </div>
                </div>
              </div>

              {settlement.show && (
                <div className="mt-3 grid grid-cols-4 gap-2 border-t border-ink-900/15 pt-2 text-center">
                  <Figure
                    label={t('battleEnd.attendance')}
                    value={settlement.show.attendance.toLocaleString()}
                  />
                  <Figure
                    label={t('battleEnd.excitement')}
                    value={`${settlement.show.excitement}`}
                    hint={arenaText(
                      locale,
                      'audience',
                      moodBand(settlement.show.excitement).label,
                      moodBand(settlement.show.excitement).label,
                    )}
                  />
                  <Figure
                    label={t('battleEnd.satisfaction')}
                    value={`${settlement.show.satisfaction}`}
                  />
                  <Figure
                    label={t('battleEnd.audience')}
                    value={`${settlement.show.audienceDelta >= 0 ? '+' : ''}${settlement.show.audienceDelta}`}
                    hint={t('battleEnd.audienceNow', { n: settlement.show.audienceAfter })}
                    tone={
                      settlement.show.audienceDelta > 0
                        ? 'good'
                        : settlement.show.audienceDelta < 0
                          ? 'bad'
                          : undefined
                    }
                  />
                </div>
              )}

              {statusUp !== undefined && (
                <div className="mt-3 border-t border-ink-900/15 pt-2 text-center text-sm font-bold text-gold-400">
                  {t('battleEnd.statusUp', { n: statusUp, title: titleText })}
                </div>
              )}
            </div>
          )}

          {/* 双方 */}
          <div className="mt-6 grid grid-cols-2 gap-6">
            <Tally side="blue" fighters={blue} i18n={i18n} />
            <Tally side="red" fighters={red} i18n={i18n} />
          </div>

          {(deaths > 0 || injured > 0) && (
            <div className="mt-4 flex justify-center gap-6 text-xs">
              {deaths > 0 && (
                <span className="text-blood-700">{t('battleEnd.deaths', { n: deaths })}</span>
              )}
              {injured > 0 && (
                <span className="text-ink-500">{t('battleEnd.injured', { n: injured })}</span>
              )}
            </div>
          )}

          {/* 对手的最后一句 */}
          {enemyLastLine && enemyLineFighter && (
            <blockquote className="mt-6 border-l-2 border-blood-700/50 pl-4">
              <p className="font-serif text-base leading-7 text-ink-800">
                {t('battleLog.quote', { text: i18n.reasoning(enemyLastLine) })}
              </p>
              <footer className="mt-1 text-[13px] text-ink-500">
                {i18n.givenName(enemyLineFighter.name)} ·{' '}
                {i18n.culture(enemyLineFighter.cultureName)} ·{' '}
                {!enemyLineFighter.alive
                  ? t('battleEnd.lastWordsDead')
                  : enemyLineFighter.surrendered
                    ? t('battleEnd.lastWordsSurrender')
                    : t('battleEnd.lastWords')}
              </footer>
            </blockquote>
          )}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              onClick={onReplay}
              className="cut btn-gold-ghost px-5 py-2 text-sm font-bold tracking-widest [--cut:8px]"
            >
              {t('battleEnd.replay')}
            </button>
            {onLog && (
              <button
                onClick={onLog}
                className="cut btn-gold-ghost px-5 py-2 text-sm font-bold tracking-widest [--cut:8px]"
              >
                {t('battleEnd.log')}
              </button>
            )}
            {share && (
              <button
                onClick={share.onShare}
                disabled={share.state === 'busy'}
                className="cut btn-gold-ghost px-5 py-2 text-sm font-bold tracking-widest [--cut:8px] disabled:opacity-50"
              >
                {share.state === 'busy'
                  ? t('battleEnd.sharing')
                  : share.state === 'copied'
                    ? t('battleEnd.copied')
                    : share.state === 'shared'
                      ? t('battleEnd.shared')
                      : t('battleEnd.share')}
              </button>
            )}
            <Button onClick={onClose}>
              {viewOnly ? t('battleEnd.backShared') : t('battleEnd.back')}
            </Button>
          </div>
          {share && share.state === 'failed' && (
            <p className="mt-3 text-center text-xs text-blood-700">{t('battleEnd.shareFailed')}</p>
          )}
          {share?.url && share.state !== 'failed' && (
            <div className="mt-3 text-center">
              <p className="text-[11px] text-ink-500">{t('battleEnd.shareHint')}</p>
              <input
                readOnly
                value={share.url}
                onFocus={(e) => e.currentTarget.select()}
                className="mt-1 w-full max-w-sm border border-gold-400/40 bg-black/40 px-2 py-1 text-center font-mono text-xs text-parchment-100"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Tally({
  side,
  fighters,
  i18n,
}: {
  side: Side
  fighters: readonly SimpleFighter[]
  i18n: I18n
}) {
  const { t } = i18n
  const isBlue = side === 'blue'
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span
          className={`cut px-2 py-0.5 text-[12px] font-bold tracking-widest text-white [--cut:5px] ${
            isBlue ? 'bg-cobalt-500' : 'bg-verm-500'
          }`}
        >
          {isBlue ? t('battleEnd.ours') : t('battleEnd.theirs')}
        </span>
        <span className="text-[12px] text-ink-500">
          {t('common.people', { n: fighters.length })}
        </span>
      </div>
      <ul className="space-y-1.5">
        {fighters.map((f) => {
          const ratio = f.maxHp > 0 ? Math.max(0, f.hp / f.maxHp) : 0
          return (
            <li key={f.id}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate font-serif text-ink-900">{i18n.givenName(f.name)}</span>
                <span
                  className={`shrink-0 tabular-nums ${
                    !f.alive ? 'text-blood-700' : f.surrendered ? 'text-ink-500' : 'text-ink-700'
                  }`}
                >
                  {!f.alive
                    ? t('battle.state.dead')
                    : f.surrendered
                      ? t('battle.state.surrendered')
                      : `${Math.round(f.hp)}`}
                </span>
              </div>
              {f.alive && (
                <div className="mt-0.5 h-1 overflow-hidden rounded-[1px] bg-ink-900/15">
                  <div
                    className={`h-full ${
                      ratio > 0.5 ? 'bg-bronze-600' : ratio > 0.2 ? 'bg-bronze-400' : 'bg-blood-600'
                    }`}
                    style={{ width: `${ratio * 100}%` }}
                  />
                </div>
              )}
              <div className="mt-0.5 text-[12px] text-ink-500">
                {i18n.culture(f.cultureName)} · {i18n.rare(f.rare)}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** 结算里的一个小数字（到场 / 精彩度 / 口碑 / 涨粉） */
function Figure({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint?: string
  tone?: 'good' | 'bad'
}) {
  const cls = tone === 'good' ? 'text-gold-400' : tone === 'bad' ? 'text-blood-700' : 'text-ink-900'
  return (
    <div>
      <div className="text-[12px] text-ink-500">{label}</div>
      <div className={`num text-2xl ${cls}`}>{value}</div>
      {hint && <div className="text-[12px] text-ink-300">{hint}</div>}
    </div>
  )
}
