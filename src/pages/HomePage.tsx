import { Button } from '../components/Button'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'
import { useAuthStore } from '../store/auth'

export function HomePage() {
  const save = useSaveStore((s) => s.save)
  const grantGold = useSaveStore((s) => s.grantGold)
  const navigate = useUIStore((s) => s.navigate)
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)

  if (!save) return null
  const { manager } = save
  const aliveFighters = save.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired')

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <header className="flex items-baseline justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-bronze-400">
            竞技场经理
          </h1>
          <p className="text-sm text-stone-500">Gladiator Tycoon · Phase 2 MVP</p>
        </div>
        <div className="text-right text-xs text-stone-500">
          {user?.displayName ?? user?.email}
          <button
            onClick={() => void signOut()}
            className="ml-2 underline hover:text-bronze-400"
          >
            登出
          </button>
        </div>
      </header>

      <section className="rounded-md border border-stone-700 bg-stone-800/60 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-lg text-bronze-400">经理面板</h2>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-wider text-stone-500">
              测试金主
            </span>
            <Button variant="secondary" onClick={() => void grantGold(5000)}>
              + 5000 g
            </Button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="姓名" value={manager.name} />
          <Stat label="社会地位" value={`${manager.socialStatus} 级`} />
          <Stat label="第几日" value={`Day ${manager.dayIndex}`} />
          <Stat label="斗士在册" value={`${aliveFighters.length} 人`} />
          <Stat label="金币" value={manager.gold} highlight />
          <Stat label="生活用品" value={manager.lifestock} />
          <Stat label="声望" value={manager.prestige} />
          <Stat label="影响力" value={manager.influence} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NavCard
          title="招募斗士"
          desc={`花 300 金币换一只未知。当前 ${manager.gold} g`}
          onClick={() => navigate('recruit')}
        />
        <NavCard
          title="斗士收藏"
          desc={`${aliveFighters.length} 名斗士在册`}
          onClick={() => navigate('collection')}
        />
        <NavCard
          title="安排出战"
          desc={`挑两个，让他们在网格里互殴`}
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

function NavCard({
  title,
  desc,
  onClick,
}: {
  title: string
  desc: string
  onClick: () => void
}) {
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
