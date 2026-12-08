// 训练所（院子）：主界面的第二个视图。
//
// 默认是 3D 夜景小院（scene/ludus/LudusScene，单独分包懒加载）：七块地按等级长房子，
// 没建的是围绳工地 + 金色蓝图虚影，自己的斗士在院子里走动、在木人前练剑。
// 选了 2D 画面或者没有 WebGL 时退回原来的 canvas 平面图（LudusPlan2D）。
//
// 标牌在这里画（要 i18n），场景只负责把它钉在房子上方。

import { lazy, Suspense, useMemo } from 'react'

import { FACILITY_ORDER, type FacilityKey } from '../data/facilities'
import { WEAPONS } from '../data/weapons'
import { levelOf, type FacilityLevels } from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import type { Fighter } from '../models/Fighter'
import { useGraphicsStore } from '../store/graphics'
import { heroLookOf } from './hero/look'
import { gearOfWeapon } from './hero/portrait'
import { LudusPlan2D, type PlotInfo } from './LudusPlan2D'

export type { PlotInfo }

const LudusScene = lazy(() =>
  import('../scene/ludus/LudusScene').then((m) => ({ default: m.LudusScene })),
)

interface Props {
  facilities: FacilityLevels | undefined
  plots: readonly PlotInfo[]
  onPick(key: FacilityKey): void
  /** 今天在院子里的人（不含出征、养伤的）：3D 院子里走动 */
  fighters?: readonly Fighter[]
}

/** 等级：三颗菱形，亮几颗就是几级 */
function Pips({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={`inline-block h-2.5 w-2.5 rotate-45 ${
            n <= level
              ? 'bg-gold-400 shadow-[0_0_6px_rgba(255,200,80,.8)]'
              : 'border border-ink-500/70 bg-night-900/60'
          }`}
        />
      ))}
    </span>
  )
}

function Plaque({
  p,
  hover,
  onPick,
}: {
  p: PlotInfo
  hover: boolean
  onPick(k: FacilityKey): void
}) {
  const { t } = useI18n()
  const built = p.level > 0
  return (
    <button
      onClick={() => onPick(p.key)}
      className={`cut block min-w-[150px] select-none px-4 pb-2 pt-1.5 max-md:min-w-0 max-md:px-2 max-md:pb-1 max-md:pt-1 text-center leading-tight whitespace-nowrap transition [--cut:10px] ${
        built
          ? 'border-b-[3px] border-gold-400 bg-night-950/85 shadow-[0_6px_18px_rgba(0,0,0,.45)]'
          : 'border-2 border-dashed border-gold-400/80 bg-night-950/70'
      } ${hover ? 'scale-110 bg-cobalt-700/90' : ''}`}
    >
      <div
        className={`text-[17px] font-black max-md:text-[13px] ${built ? 'text-white' : 'text-parchment-100'}`}
      >
        {p.name}
      </div>
      <div className="mt-1 flex items-center justify-center gap-2">
        {built ? (
          <>
            <Pips level={p.level} />
            <span className="num text-[15px] text-gold-400">L{p.level}</span>
          </>
        ) : (
          <span className="text-[13px] font-bold text-gold-300">{t('ludus.unbuilt')}</span>
        )}
      </div>
      {built && p.status && (
        <div
          className={`mt-1 text-[14px] font-bold max-md:hidden ${p.alert ? 'text-verm-300' : 'text-parchment-200'}`}
        >
          {p.status}
        </div>
      )}
      {p.next && (
        <div
          className={`mt-1.5 px-2 py-0.5 text-[13px] font-black max-md:mt-1 max-md:px-1 max-md:text-[12px] ${
            !built
              ? p.next.affordable
                ? 'bg-gold-400 text-[#201300]'
                : 'bg-night-700 text-ink-300'
              : hover
                ? p.next.affordable
                  ? 'bg-cobalt-500 text-white'
                  : 'bg-night-700 text-ink-300'
                : 'hidden'
          }`}
        >
          {built
            ? t('ludus.upgrade', { level: p.level + 1, cost: p.next.cost })
            : t('ludus.build', { cost: p.next.cost })}
        </div>
      )}
      {built && !p.next && hover && (
        <div className="mt-1.5 text-[13px] font-bold text-gold-300">{t('ludus.maxed')}</div>
      )}
    </button>
  )
}

export function LudusPlan({ facilities, plots, onPick, fighters = [] }: Props) {
  const renderer = useGraphicsStore((s) => s.renderer)
  const quality = useGraphicsStore((s) => s.quality)
  const webgl = useGraphicsStore((s) => s.webgl)
  const { t } = useI18n()

  const levels = useMemo(() => {
    const out = {} as Record<FacilityKey, number>
    for (const k of FACILITY_ORDER) out[k] = levelOf(facilities, k)
    return out
  }, [facilities])
  const byKey = useMemo(() => new Map(plots.map((p) => [p.key, p])), [plots])
  const pickable = useMemo(() => plots.map((p) => p.key), [plots])
  const walkers = useMemo(
    () =>
      fighters.map((f) => {
        const look = heroLookOf(f)
        return {
          id: f.id,
          gear: gearOfWeapon(WEAPONS[f.preferredWeapon].type),
          female: look.female,
          look: look.look,
        }
      }),
    [fighters],
  )

  if (renderer === '2d' || !webgl) {
    return <LudusPlan2D facilities={facilities} plots={plots} onPick={onPick} />
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#141a36]">
      <Suspense
        fallback={
          <div className="absolute inset-0 grid place-items-center text-lg font-bold text-parchment-200">
            {t('ludus.loading')}
          </div>
        }
      >
        <LudusScene
          levels={levels}
          pickable={pickable}
          onPick={onPick}
          walkers={walkers}
          quality={quality}
          label={(k, hover) => {
            const p = byKey.get(k)
            return p ? <Plaque p={p} hover={hover} onPick={onPick} /> : null
          }}
        />
      </Suspense>
    </div>
  )
}
