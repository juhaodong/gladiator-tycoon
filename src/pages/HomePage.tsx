import { Button } from '../components/Button'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { GAME_CONSTANTS } from '../data/constants'
import { useI18n } from '../hooks/useI18n'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'
import { useAuthStore } from '../store/auth'

export function HomePage() {
  const save = useSaveStore((s) => s.save)
  const grantGold = useSaveStore((s) => s.grantGold)
  const navigate = useUIStore((s) => s.navigate)
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const { t } = useI18n()

  if (!save) return null
  const { manager } = save
  const aliveFighters = save.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired')

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <header className="flex items-baseline justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-bronze-400">
            {t('home.title')}
          </h1>
          <p className="text-sm text-stone-500">{t('home.subtitle')}</p>
        </div>
        <div className="flex flex-col items-end gap-2 text-right text-xs text-stone-500">
          <LanguageSwitcher />
          <div>
            {user?.displayName ?? user?.email}
            <button onClick={() => void signOut()} className="ml-2 underline hover:text-bronze-400">
              {t('home.signOut')}
            </button>
          </div>
        </div>
      </header>

      <section className="rounded-md border border-stone-700 bg-stone-800/60 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-lg text-bronze-400">{t('home.managerPanel')}</h2>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-wider text-stone-500">
              {t('home.testSponsor')}
            </span>
            <Button variant="secondary" onClick={() => void grantGold(5000)}>
              + 5000 g
            </Button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label={t('home.stat.name')} value={manager.name} />
          <Stat
            label={t('home.stat.socialStatus')}
            value={t('home.socialStatusValue', { n: manager.socialStatus })}
          />
          <Stat label={t('home.stat.day')} value={t('home.dayValue', { n: manager.dayIndex })} />
          <Stat
            label={t('home.stat.roster')}
            value={t('home.rosterValue', { n: aliveFighters.length })}
          />
          <Stat label={t('home.stat.gold')} value={manager.gold} highlight />
          <Stat label={t('home.stat.lifestock')} value={manager.lifestock} />
          <Stat label={t('home.stat.prestige')} value={manager.prestige} />
          <Stat label={t('home.stat.influence')} value={manager.influence} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NavCard
          title={t('home.nav.recruitTitle')}
          desc={t('home.nav.recruitDesc', {
            cost: GAME_CONSTANTS.RECRUIT_COST,
            gold: manager.gold,
          })}
          onClick={() => navigate('recruit')}
        />
        <NavCard
          title={t('home.nav.collectionTitle')}
          desc={t('home.nav.collectionDesc', { n: aliveFighters.length })}
          onClick={() => navigate('collection')}
        />
        <NavCard
          title={t('home.nav.battleTitle')}
          desc={t('home.nav.battleDesc')}
          onClick={() => navigate('battle-setup')}
        />
      </section>
    </div>
  )
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string
  value: string | number
  highlight?: boolean
}) {
  return (
    <div>
      <div className="text-xs text-stone-500">{label}</div>
      <div
        className={`mt-0.5 font-serif text-xl tabular-nums ${
          highlight ? 'text-bronze-400' : 'text-stone-100'
        }`}
      >
        {value}
      </div>
    </div>
  )
}

function NavCard({ title, desc, onClick }: { title: string; desc: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-md border border-stone-700 bg-stone-800/40 p-4 text-left transition hover:border-bronze-400"
    >
      <div className="font-serif text-lg text-bronze-400">{title}</div>
      <div className="mt-1 text-xs text-stone-400">{desc}</div>
    </button>
  )
}
