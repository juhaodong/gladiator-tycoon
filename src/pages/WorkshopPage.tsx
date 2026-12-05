// 模型工坊：把代码生成的 3D 模型全部摆出来看。地址栏 #workshop 进入，不需要登录。
//
// 手机竖屏：上面 3D 画面，下面一排排按钮（可滚动）；宽屏：右侧面板。
// 这一页只负责"看"，不读存档、不改存档。

import { useMemo, useState } from 'react'

import { CULTURES } from '../data/cultures'
import { RARES, type RareType } from '../data/rares'
import { WEAPONS, type WeaponType } from '../data/weapons'
import { useI18n } from '../hooks/useI18n'
import { FighterModel } from '../scene/FighterModel'
import { IDLE_POSE, type ActionKind, type PoseState } from '../scene/fighter/pose'
import { PALETTE } from '../scene/palette'
import { sampleLook } from '../scene/samples'
import { SceneCanvas } from '../scene/SceneCanvas'
import { sandTexture } from '../scene/textures'
import { useGraphicsStore } from '../store/graphics'

type Anim = 'idle' | 'walk' | 'attack' | 'hit' | 'unsteady' | 'down' | 'death'
const ANIMS: Anim[] = ['idle', 'walk', 'attack', 'hit', 'unsteady', 'down', 'death']

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

function attackKind(w: WeaponType): ActionKind {
  return w === 'Arrow' ? 'shoot' : w === 'Spire' ? 'throw' : 'strike'
}

/** 工坊里的动作都循环播放，节奏放慢一点方便看清 */
function loopPose(anim: Anim, weapon: WeaponType, time: number): PoseState {
  const s: PoseState = { ...IDLE_POSE, time }
  switch (anim) {
    case 'walk':
      return { ...s, walk: 1, stride: time * 7 }
    case 'attack': {
      const cycle = 1.6
      return {
        ...s,
        action: attackKind(weapon),
        actionT: (time % cycle) / (weapon === 'Arrow' ? 1.2 : 0.8),
        swingDir: Math.floor(time / cycle) % 2 ? -1 : 1,
      }
    }
    case 'hit':
      return { ...s, hitT: (time % 1.4) / 0.6 }
    case 'unsteady':
      return { ...s, unsteady: 1 }
    case 'down':
      return { ...s, down: clamp01((time % 3) / 0.7) }
    case 'death':
      return { ...s, dead: clamp01((time % 3.5) / 0.9) }
    default:
      return s
  }
}

function Ground() {
  const tex = useMemo(() => {
    const t = sandTexture().clone()
    t.repeat.set(5, 5)
    t.needsUpdate = true
    return t
  }, [])
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      <circleGeometry args={[12, 48]} />
      <meshStandardMaterial map={tex} roughness={1} color={PALETTE.sandLight} />
    </mesh>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-10 rounded border px-3 py-1.5 text-sm transition-colors ${
        active
          ? 'border-bronze-400 bg-bronze-600 text-parchment-50'
          : 'border-sand-700 bg-sand-900 text-parchment-200 hover:border-bronze-600'
      }`}
    >
      {children}
    </button>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-1 text-xs tracking-wider text-ink-300">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}

export default function WorkshopPage() {
  const i18n = useI18n()
  const { t } = i18n
  const quality = useGraphicsStore((s) => s.quality)
  const setQuality = useGraphicsStore((s) => s.setQuality)

  const [mode, setMode] = useState<'single' | 'lineup'>('single')
  const [seed, setSeed] = useState(7)
  const [culture, setCulture] = useState<string>(CULTURES[0].name)
  const [weapon, setWeapon] = useState<WeaponType>('Shield')
  const [rare, setRare] = useState<RareType>('天才')
  const [female, setFemale] = useState(false)
  const [anim, setAnim] = useState<Anim>('idle')

  const single = useMemo(
    () => sampleLook({ seed, culture, rare, female }),
    [seed, culture, rare, female],
  )
  const lineup = useMemo(
    () =>
      WEAPONS.map((w, i) => ({
        weapon: w.type,
        look: sampleLook({
          seed: seed * 31 + i,
          rare: RARES[(seed + i) % RARES.length].type,
          female: (seed + i) % 4 === 0,
        }),
      })),
    [seed],
  )

  const singleCam: [number, number, number] = [1.6, 1.7, 3.6]
  const lineupCam: [number, number, number] = [0, 3.4, 7.5]

  return (
    <main className="flex h-dvh flex-col bg-sand-950 text-parchment-100 lg:flex-row">
      <div className="relative min-h-0 flex-1">
        <SceneCanvas
          key={mode}
          quality={quality}
          camera={mode === 'single' ? singleCam : lineupCam}
          target={[0, 0.9, 0]}
          maxDistance={mode === 'single' ? 7 : 16}
        >
          <Ground />
          {mode === 'single' ? (
            <FighterModel
              look={single}
              weapon={weapon}
              poseAt={(time) => loopPose(anim, weapon, time)}
            />
          ) : (
            lineup.map((f, i) => (
              <FighterModel
                key={i}
                look={f.look}
                weapon={f.weapon}
                // 两排：前排 4 个、后排 3 个，手机竖屏也装得下
                position={i < 4 ? [(i - 1.5) * 1.25, 0, 0.7] : [(i - 5) * 1.25, 0, -0.9]}
                poseAt={(time) => loopPose(anim, f.weapon, time + i * 0.23)}
              />
            ))
          )}
        </SceneCanvas>
        <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
          <h1 className="font-serif text-lg text-parchment-50">{t('workshop.title')}</h1>
          <p className="text-xs text-ink-300">{t('workshop.subtitle')}</p>
        </div>
      </div>

      <aside className="max-h-[44dvh] overflow-y-auto border-t border-sand-700 bg-sand-900/95 p-3 lg:max-h-none lg:w-96 lg:border-t-0 lg:border-l">
        <Row label="">
          <Chip active={mode === 'single'} onClick={() => setMode('single')}>
            {t('workshop.single')}
          </Chip>
          <Chip active={mode === 'lineup'} onClick={() => setMode('lineup')}>
            {t('workshop.lineup')}
          </Chip>
          <Chip active={false} onClick={() => setSeed((s) => s + 1)}>
            {t('workshop.reroll')}
          </Chip>
        </Row>

        <Row label={t('workshop.anim')}>
          {ANIMS.map((a) => (
            <Chip key={a} active={anim === a} onClick={() => setAnim(a)}>
              {t(`workshop.anims.${a}`)}
            </Chip>
          ))}
        </Row>

        {mode === 'single' && (
          <>
            <Row label={t('workshop.weapon')}>
              {WEAPONS.map((w) => (
                <Chip key={w.type} active={weapon === w.type} onClick={() => setWeapon(w.type)}>
                  {i18n.weapon(w.name)}
                </Chip>
              ))}
            </Row>
            <Row label={t('workshop.rarity')}>
              {RARES.map((r) => (
                <Chip key={r.type} active={rare === r.type} onClick={() => setRare(r.type)}>
                  {i18n.rare(r.type)}
                </Chip>
              ))}
            </Row>
            <Row label={t('workshop.gender')}>
              <Chip active={!female} onClick={() => setFemale(false)}>
                {t('workshop.male')}
              </Chip>
              <Chip active={female} onClick={() => setFemale(true)}>
                {t('workshop.female')}
              </Chip>
            </Row>
            <Row label={t('workshop.culture')}>
              {CULTURES.map((c) => (
                <Chip key={c.name} active={culture === c.name} onClick={() => setCulture(c.name)}>
                  {i18n.culture(c.name)}
                </Chip>
              ))}
            </Row>
          </>
        )}

        <Row label={t('graphics.quality')}>
          <Chip active={quality === 'high'} onClick={() => setQuality('high')}>
            {t('graphics.high')}
          </Chip>
          <Chip active={quality === 'low'} onClick={() => setQuality('low')}>
            {t('graphics.low')}
          </Chip>
        </Row>

        <a href="#" className="mt-2 inline-block text-sm text-bronze-400 underline">
          {t('workshop.back')}
        </a>
      </aside>
    </main>
  )
}
