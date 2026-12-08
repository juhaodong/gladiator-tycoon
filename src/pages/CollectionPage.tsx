import { FighterCard } from '../components/FighterCard'
import { HeaderPill, PageHeader } from '../components/ui/PageHeader'
import { useI18n } from '../hooks/useI18n'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function CollectionPage() {
  const save = useSaveStore((s) => s.save)
  const navigate = useUIStore((s) => s.navigate)
  const { t } = useI18n()
  if (!save) return null

  const fighters = save.fighters

  return (
    <div className="mx-auto max-w-[92rem] space-y-6 px-10 py-6 max-md:space-y-4 max-md:px-3 max-md:py-4">
      <PageHeader
        kicker={t('kicker.roster')}
        title={t('collection.title')}
        onBack={() => navigate('home')}
        right={<HeaderPill label={t('home.roster')} value={fighters.length} />}
      />

      {fighters.length === 0 ? (
        <div className="parchment cut-card p-12 text-center text-ink-500">
          {t('collection.empty')}
          <br />
          <button onClick={() => navigate('recruit')} className="mt-2 text-gold-400 underline">
            {t('collection.goRecruit')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {fighters.map((f) => (
            <FighterCard
              key={f.id}
              fighter={f}
              onClick={() => navigate('fighter-detail', { fighterId: f.id })}
            />
          ))}
        </div>
      )}
    </div>
  )
}
