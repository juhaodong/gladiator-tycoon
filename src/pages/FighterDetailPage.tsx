import { useState } from 'react'

import { InjuryNote } from '../components/ui/Injury'
import { Button } from '../components/Button'
import { HeroPanel } from '../components/hero/HeroPanel'
import { PageHeader } from '../components/ui/PageHeader'
import { TrainingPanel } from '../components/TrainingPanel'
import { PROFICIENCY_NAMES } from '../data/proficiencies'
import { askOptions, brokerPrice, generateDaySchedule, isListed } from '../domain/progression'
import { LISTING_DAYS } from '../data/roster'
import { useI18n } from '../hooks/useI18n'
import { ludusText } from '../i18n/glossary/ludus'
import { matchService } from '../services'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

/** 右两栏的面板与小标题 */
const PANEL = 'parchment cut-card p-5 [--cut:14px]'
const H3 = 'kicker text-sm text-gold-400'

export function FighterDetailPage() {
  const save = useSaveStore((s) => s.save)
  const setStrategist = useSaveStore((s) => s.setStrategist)
  const setSettings = useSaveStore((s) => s.setSettings)
  const startMatch = useSaveStore((s) => s.startMatch)
  const sellToBroker = useSaveStore((s) => s.sellToBroker)
  const listOnMarket = useSaveStore((s) => s.listOnMarket)
  const unlist = useSaveStore((s) => s.unlist)
  const retireFighter = useSaveStore((s) => s.retireFighter)
  const trainFighter = useSaveStore((s) => s.trainFighter)
  const selectedId = useUIStore((s) => s.selectedFighterId)
  const navigate = useUIStore((s) => s.navigate)

  const fighter = save?.fighters.find((f) => f.id === selectedId)
  const savedKey = save?.settings.deepSeekApiKey ?? ''
  const [keyInput, setKeyInput] = useState(savedKey)
  const [savingKey, setSavingKey] = useState(false)
  const i18n = useI18n()
  const { t, locale } = i18n

  if (!save || !fighter) return null

  const played = save.playedMatchIds ?? []
  const nextDaily = generateDaySchedule(save.ownerId, save.manager.dayIndex).find(
    (m) => m.tier === 'daily' && !played.includes(m.id),
  )
  const listed = isListed(save.listings, fighter.id)
  const listing = save.listings?.find((l) => l.fighterId === fighter.id)
  const trainingToday = fighter.trainedDay === save.manager.dayIndex
  const canBattle =
    (fighter.status === 'healthy' || fighter.status === 'crippled') &&
    !!nextDaily &&
    !listed &&
    !trainingToday
  const envKey = (import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined)?.trim()
  const effectiveKey = (save.settings.deepSeekApiKey?.trim() || envKey || '').trim()
  const keySource = save.settings.deepSeekApiKey?.trim()
    ? t('detail.keySourcePlayer')
    : envKey
      ? t('detail.keySourceEnv')
      : t('detail.keySourceNone')

  // 「出战」= 报今天第一场还没打的小赛。更高档次的场子、自办与票价要去主页赛程里挑。
  function onBattle() {
    if (!fighter || !save || !nextDaily) return
    const { plan } = matchService.preview({
      save,
      match: nextDaily,
      blueIds: [fighter.id],
      hosted: false,
      ticket: 'standard',
    })
    navigate('battle', { match: nextDaily })
    void startMatch(plan)
  }

  async function onSaveKey() {
    setSavingKey(true)
    try {
      await setSettings({ deepSeekApiKey: keyInput.trim() })
    } finally {
      setSavingKey(false)
    }
  }

  return (
    <div className="mx-auto max-w-[92rem] space-y-6 px-10 py-6 max-md:space-y-4 max-md:px-3 max-md:py-4">
      <PageHeader
        kicker={t('kicker.record')}
        title={t('detail.title')}
        onBack={() => navigate('collection')}
        backLabel={t('detail.back')}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
        <HeroPanel fighter={fighter} />

        <div className="space-y-5">
          <section className={PANEL}>
            <h3 className={H3}>{t('detail.proficiency')}</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {PROFICIENCY_NAMES.map((name, i) => {
                const top = i === fighter.preferredWeapon
                const v = fighter.proficiencies[i]
                return (
                  <li key={name} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3">
                    <span className={top ? 'font-bold text-gold-400' : 'text-ink-700'}>
                      {i18n.proficiency(i)}
                    </span>
                    <span className="h-2 -skew-x-12 bg-night-950/80">
                      <span
                        className={`block h-full ${top ? 'bg-gradient-to-r from-gold-600 to-gold-400' : 'bg-gradient-to-r from-cobalt-700 to-cobalt-400'}`}
                        style={{ width: `${Math.min(100, v)}%` }}
                      />
                    </span>
                    <span
                      className={`num text-right text-lg ${top ? 'text-gold-400' : 'text-white'}`}
                    >
                      {v}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={`${PANEL} whitespace-pre-line text-sm leading-7 text-ink-700`}>
            <h3 className={H3}>{t('detail.story')}</h3>
            <div className="mt-2">{i18n.story(fighter)}</div>
          </section>
        </div>

        <div className="space-y-5">
          <section className={PANEL}>
            <h3 className={H3}>{t('detail.mode')}</h3>
            <div className="mt-2 flex gap-2">
              <Button
                variant={fighter.strategist === 'rule-based' ? 'secondary' : 'ghost'}
                onClick={() => void setStrategist(fighter.id, 'rule-based')}
              >
                {t('detail.ruleBased')}
              </Button>
              <Button
                variant={fighter.strategist === 'llm' ? 'secondary' : 'ghost'}
                onClick={() => void setStrategist(fighter.id, 'llm')}
              >
                {t('detail.llm')}
              </Button>
            </div>
            <p className="mt-2 text-xs text-ink-500">
              {fighter.strategist === 'llm' ? t('detail.llmHint') : t('detail.ruleHint')}
            </p>

            {fighter.strategist === 'llm' && (
              <div className="mt-3 rounded-sm border border-cobalt-500/30 bg-night-950/50 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs uppercase tracking-wider text-ink-500">
                    DeepSeek API Key
                  </span>
                  <span
                    className={`text-xs ${effectiveKey ? 'text-bronze-400' : 'text-blood-600'}`}
                  >
                    {keySource}
                  </span>
                </div>
                <input
                  type="password"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="sk-..."
                  className="mt-2 w-full rounded-sm border border-cobalt-500/30 bg-night-950 px-2 py-1 font-mono text-xs text-ink-900"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[13px] text-ink-500">{t('detail.keyNote')}</span>
                  <Button
                    variant="secondary"
                    onClick={() => void onSaveKey()}
                    disabled={savingKey || keyInput === savedKey}
                  >
                    {savingKey ? t('common.saving') : t('common.save')}
                  </Button>
                </div>
                {!effectiveKey && (
                  <p className="mt-2 text-[13px] text-blood-600">{t('detail.noKey')}</p>
                )}
              </div>
            )}
          </section>

          <section className={PANEL}>
            <h3 className={H3}>{t('training.title')}</h3>
            <TrainingPanel
              save={save}
              fighter={fighter}
              onTrain={(target) => void trainFighter(fighter.id, target)}
            />
          </section>

          <section className={PANEL}>
            <h3 className={H3}>{t('detail.sendOut')}</h3>
            <Button onClick={onBattle} disabled={!canBattle} className="mt-2 w-full">
              {t('detail.fightDaily')}
            </Button>
            {fighter.status === 'injured' ? (
              <InjuryNote fighter={fighter} facilities={save?.facilities} />
            ) : (
              fighter.status !== 'healthy' &&
              fighter.status !== 'crippled' && (
                <p className="mt-1 text-xs text-blood-600">
                  {t('detail.cannotFight', { status: i18n.status(fighter.status) })}
                </p>
              )
            )}
            {listed && <p className="mt-1 text-xs text-blood-600">{t('detail.listedNoFight')}</p>}
            {trainingToday && (
              <p className="mt-1 text-xs text-cobalt-300">{t('training.trainedToday')}</p>
            )}
            {!nextDaily && <p className="mt-1 text-xs text-ink-500">{t('detail.noDaily')}</p>}
            <button
              onClick={() => navigate('home')}
              className="mt-2 w-full text-xs text-ink-500 underline hover:text-bronze-400"
            >
              {t('detail.viewSchedule')}
            </button>
          </section>

          {/* 出手 —— 床位有限，总有人要走 */}
          <section className={PANEL}>
            <h3 className={H3}>{t('detail.letGo')}</h3>
            <p className="mt-1 text-xs text-ink-500">
              {t('detail.valuation', { value: fighter.value })}
            </p>

            {listing ? (
              <div className="mt-3 rounded-sm border border-bronze-600/40 bg-bronze-600/10 p-3">
                <div className="font-serif text-sm text-bronze-400">
                  {t('detail.listedAt', { price: listing.askPrice })}
                </div>
                <p className="mt-1 text-xs text-ink-300">
                  {t('detail.listedBody', { days: listing.daysLeft })}
                </p>
                <button
                  onClick={() => void unlist(fighter.id)}
                  className="mt-2 text-xs text-bronze-400 underline decoration-dotted hover:text-bronze-300"
                >
                  {t('detail.unlist')}
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div>
                  <div className="text-[12px] uppercase tracking-widest text-ink-500">
                    {t('detail.brokerTitle')}
                  </div>
                  <button
                    onClick={() => void sellToBroker(fighter.id)}
                    className="mt-1 w-full cut border-0 bg-night-950/50 px-4 py-2 shadow-[inset_0_0_0_1px_rgba(91,140,255,.4)] text-left text-sm text-parchment-100 transition hover:bg-cobalt-500/20"
                  >
                    <span className="font-serif tabular-nums text-bronze-400">
                      {t('detail.brokerPrice', { price: brokerPrice(fighter) })}
                    </span>
                    <span className="ml-2 text-xs text-ink-500">{t('detail.brokerHint')}</span>
                  </button>
                </div>

                <div>
                  <div className="text-[12px] uppercase tracking-widest text-ink-500">
                    {t('detail.listTitle', { days: LISTING_DAYS })}
                  </div>
                  <div className="mt-1 space-y-1">
                    {askOptions(fighter).map((o) => (
                      <button
                        key={o.key}
                        onClick={() => void listOnMarket(fighter.id, o.key)}
                        className="flex w-full items-baseline justify-between cut border-0 bg-night-950/50 px-4 py-2 shadow-[inset_0_0_0_1px_rgba(91,140,255,.4)] text-left transition hover:bg-cobalt-500/20"
                      >
                        <span className="text-sm text-parchment-100">
                          {ludusText(locale, 'roster', o.key, o.label, 'label')}
                          <span className="ml-2 text-xs text-ink-500">
                            {ludusText(locale, 'roster', o.key, o.hint, 'hint')}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="font-serif tabular-nums text-bronze-400">
                            {o.price} g
                          </span>
                          <span className="ml-2 text-[12px] tabular-nums text-ink-500">
                            {t('detail.sellChance', {
                              n: Math.min(99, Math.round(o.chanceWithin * 100)),
                            })}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => void retireFighter(fighter.id)}
                  className="w-full text-xs text-ink-500 underline decoration-dotted hover:text-blood-400"
                >
                  {t('detail.retire')}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
