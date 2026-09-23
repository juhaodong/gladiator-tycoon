import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { PROFICIENCY_NAMES } from '../data/proficiencies'
import { useI18n } from '../hooks/useI18n'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function FighterDetailPage() {
  const save = useSaveStore((s) => s.save)
  const setStrategist = useSaveStore((s) => s.setStrategist)
  const setSettings = useSaveStore((s) => s.setSettings)
  const startMatch = useSaveStore((s) => s.startMatch)
  const selectedId = useUIStore((s) => s.selectedFighterId)
  const navigate = useUIStore((s) => s.navigate)

  const fighter = save?.fighters.find((f) => f.id === selectedId)
  const savedKey = save?.settings.deepSeekApiKey ?? ''
  const [keyInput, setKeyInput] = useState(savedKey)
  const [savingKey, setSavingKey] = useState(false)
  const i18n = useI18n()
  const { t } = i18n

  if (!save || !fighter) return null

  const canBattle = fighter.status === 'healthy' || fighter.status === 'crippled'
  const envKey = (import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined)?.trim()
  const effectiveKey = (save.settings.deepSeekApiKey?.trim() || envKey || '').trim()
  const keySource = save.settings.deepSeekApiKey?.trim()
    ? t('detail.keySourcePlayer')
    : envKey
      ? t('detail.keySourceEnv')
      : t('detail.keySourceNone')

  async function onBattle() {
    if (!fighter) return
    await startMatch([fighter.id])
    navigate('battle')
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
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('collection')}
          className="text-sm text-stone-400 hover:text-bronze-400"
        >
          {t('detail.back')}
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">{t('detail.title')}</h1>
        <span />
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <FighterCard fighter={fighter} />

        <div className="space-y-4">
          <section className="rounded-md border border-stone-700 bg-stone-800/40 p-4">
            <h3 className="text-sm uppercase tracking-wider text-stone-500">
              {t('detail.proficiency')}
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              {PROFICIENCY_NAMES.map((name, i) => (
                <li
                  key={name}
                  className={`flex justify-between ${
                    i === fighter.preferredWeapon ? 'text-bronze-400 font-medium' : 'text-stone-300'
                  }`}
                >
                  <span>{i18n.proficiency(i)}</span>
                  <span className="tabular-nums">{fighter.proficiencies[i]}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-md border border-stone-700 bg-stone-800/40 p-4">
            <h3 className="text-sm uppercase tracking-wider text-stone-500">{t('detail.mode')}</h3>
            <div className="mt-2 flex gap-2">
              <Button
                variant={fighter.strategist === 'rule-based' ? 'primary' : 'secondary'}
                onClick={() => void setStrategist(fighter.id, 'rule-based')}
              >
                {t('detail.ruleBased')}
              </Button>
              <Button
                variant={fighter.strategist === 'llm' ? 'primary' : 'secondary'}
                onClick={() => void setStrategist(fighter.id, 'llm')}
              >
                {t('detail.llm')}
              </Button>
            </div>
            <p className="mt-2 text-xs text-stone-500">
              {fighter.strategist === 'llm' ? t('detail.llmHint') : t('detail.ruleHint')}
            </p>

            {fighter.strategist === 'llm' && (
              <div className="mt-3 rounded-sm border border-stone-700 bg-stone-900/50 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs uppercase tracking-wider text-stone-500">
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
                  className="mt-2 w-full rounded-sm border border-stone-700 bg-stone-950 px-2 py-1 font-mono text-xs text-stone-200"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-stone-500">{t('detail.keyNote')}</span>
                  <Button
                    variant="secondary"
                    onClick={() => void onSaveKey()}
                    disabled={savingKey || keyInput === savedKey}
                  >
                    {savingKey ? t('common.saving') : t('common.save')}
                  </Button>
                </div>
                {!effectiveKey && (
                  <p className="mt-2 text-[11px] text-blood-600">{t('detail.noKey')}</p>
                )}
              </div>
            )}
          </section>

          <section className="rounded-md border border-stone-700 bg-stone-800/40 p-4">
            <h3 className="text-sm uppercase tracking-wider text-stone-500">
              {t('detail.sendOut')}
            </h3>
            <Button onClick={() => void onBattle()} disabled={!canBattle} className="mt-2 w-full">
              {t('detail.fightNpc')}
            </Button>
            {!canBattle && (
              <p className="mt-1 text-xs text-blood-600">
                {t('detail.cannotFight', { status: i18n.status(fighter.status) })}
              </p>
            )}
          </section>
        </div>
      </div>

      <section className="rounded-md border border-stone-700 bg-stone-900/60 p-4 font-serif leading-relaxed text-parchment-200 whitespace-pre-line">
        {i18n.story(fighter)}
      </section>
    </div>
  )
}
