// 模型工坊：把代码生成的 3D 模型全部摆出来看。地址栏 #workshop 进入，不需要登录。
//
// 手机竖屏：上面 3D 画面，下面一排排按钮（可滚动）；宽屏：右侧面板。
// 这一页只负责"看"，不读存档、不改存档。

import { useMemo, useState } from 'react'

import { CULTURES } from '../data/cultures'
import { RARES, type RareType } from '../data/rares'
import { WEAPONS, type WeaponType } from '../data/weapons'
import { useI18n } from '../hooks/useI18n'
import { AnimeHead } from '../scene/anime/AnimeHead'
import { VrmFighter } from '../scene/vrm/VrmFighter'
import * as THREE from 'three'
import { Arena } from '../scene/arena/Arena'
import { ArenaFit } from '../scene/arena/ArenaFit'
import { AnimDemo } from './AnimDemo'
import { BattleHarness } from './BattleHarness'
import { cellToWorld, clearShot, TEAM_BLUE, TEAM_RED } from '../scene/arena/layout'
import { insideArena } from '../domain/combat/shape'
import { GAME_CONSTANTS } from '../data/constants'
import { VRM_ATTACK, VRM_GEARS, type VrmGear } from '../scene/vrm/pose'
import { VRM_POSE_OVERRIDE } from '../scene/vrm/pose'
import { AutoFrame } from '../scene/AutoFrame'
import { FighterModel } from '../scene/FighterModel'
import { HERO_OVERRIDE } from '../scene/fighter/hero'
import type { FighterLook } from '../scene/fighter/look'
import { IDLE_POSE, slowMoDeath, type ActionKind, type PoseState } from '../scene/fighter/pose'
import { sampleLook } from '../scene/samples'
import { SceneCanvas } from '../scene/SceneCanvas'
import { sandTexture } from '../scene/textures'
import { SILHOUETTE } from '../scene/toon'
import { useGraphicsStore } from '../store/graphics'

type Anim = 'hero' | 'idle' | 'walk' | 'attack' | 'hit' | 'unsteady' | 'down' | 'death'
const ANIMS: Anim[] = ['hero', 'idle', 'walk', 'attack', 'hit', 'unsteady', 'down', 'death']

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

function attackKind(w: WeaponType): ActionKind {
  return w === 'Arrow' ? 'shoot' : w === 'Spire' ? 'throw' : 'strike'
}

/** 每个动作循环一次的秒数。节奏比实战慢一点，方便看清 */
const CYCLE: Record<Anim, number> = {
  hero: 4,
  idle: 4,
  walk: 0.9,
  attack: 1.6,
  hit: 1.4,
  unsteady: 2.4,
  down: 3,
  death: 4,
}

/** 一招多少秒（actionT 0→1） */
const attackDur = (w: WeaponType) => (w === 'Arrow' ? 1.2 : 0.8)

/** 工坊里的动作循环播放；time 是秒 */
function loopPose(anim: Anim, weapon: WeaponType, time: number): PoseState {
  const s: PoseState = { ...IDLE_POSE, time }
  const cyc = CYCLE[anim]
  const local = time % cyc
  switch (anim) {
    case 'walk':
      return { ...s, walk: 1, stride: (local / cyc) * Math.PI * 2 }
    case 'attack':
      return {
        ...s,
        action: attackKind(weapon),
        actionT: local / attackDur(weapon),
        swingDir: Math.floor(time / cyc) % 2 ? -1 : 1,
      }
    case 'hit': {
      const hitT = local / 0.6
      return { ...s, hitT, flash: 1 - clamp01(hitT * 2.5) }
    }
    case 'unsteady':
      return { ...s, unsteady: 1 }
    case 'down':
      return { ...s, down: clamp01(local / 0.7) }
    case 'death': {
      const dead = slowMoDeath(local)
      return {
        ...s,
        dead,
        flash: 1 - clamp01(local * 4),
        fade: clamp01((local - 2.4) / 1.2) * 0.45,
      }
    }
    default:
      return s
  }
}

declare global {
  interface Window {
    __wsTime?: number
  }
}

/** 截图取景：?far=1.3 镜头退远、?tz=0.4 画面中心往斗士前方挪（看出手扑出去的那一截） */
const FAR = Number(new URLSearchParams(window.location.search).get('far') ?? 1)
const TZ = Number(new URLSearchParams(window.location.search).get('tz') ?? 0)

/** 列队同时出手（?sync=1）：七个人的时间不再错开 */
const SYNC = new URLSearchParams(window.location.search).get('sync') === '1'

/** 地址栏参数：?weapon=Long&anim=attack&t=0.3&view=side —— 截图、对比时把画面钉住 */
function param(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name)
}

/**
 * 旧的程序化低模（q / front / side / hero / face… 和旧列队）已经废弃，只在 ?legacy=1 时出现。
 * 其余情况一律进 VRM：不带参数打开工坊 = VRM 斗士在竞技场里（view=vrm&arena=1&fit=1）。
 * 在模块加载时改写地址栏参数，下面所有 param() 读到的都是改写后的值。
 */
const LEGACY = param('legacy') === '1'
if (!LEGACY && param('battle3d') !== '1' && param('anim') !== '1') {
  const sp = new URLSearchParams(window.location.search)
  const v = sp.get('view')
  if (!v) {
    sp.set('view', 'vrm')
    sp.set('arena', '1')
    sp.set('fit', '1')
  } else if (!['vrm', 'vrmface', 'vrmface34'].includes(v)) sp.set('view', 'vrm')
  sp.delete('mode')
  window.history.replaceState(null, '', `${window.location.pathname}?${sp}${window.location.hash}`)
}

// 剪影测试：整页只在加载时读一次（切换要刷新），材质里的全局开关跟着它
if (param('silhouette') === '1') SILHOUETTE.value = 1
// 调定格姿势：?hp={"shR":[-0.3,0,1.2]} 覆盖当前流派的几项
try {
  HERO_OVERRIDE.value = JSON.parse(param('hp') ?? '{}')
} catch {
  HERO_OVERRIDE.value = {}
}

try {
  VRM_POSE_OVERRIDE.value = param('vp') ? JSON.parse(param('vp')!) : null
} catch {
  VRM_POSE_OVERRIDE.value = null
}

type View =
  | 'q'
  | 'front'
  | 'side'
  | 'face'
  | 'face34'
  | 'hero'
  | 'anime'
  | 'anime34'
  | 'animeside'
  | 'vrm'
  | 'vrmface'
  | 'vrmface34'
const VIEWS = ['q', 'front', 'side'] as const
/** 单人：低机位（镜头在腰高）、FOV 30 的仰拍 —— 人显得高大 */
const SINGLE_CAM: Record<View, [number, number, number]> = {
  q: [2.3, 1.0, 4.9],
  front: [0, 1.0, 5.4],
  side: [5.4, 1.0, 0.3],
  // 脸部特写（只走地址栏 ?view=face / face34）
  face: [0, 1.72, 1.55],
  face34: [0.95, 1.72, 1.25],
  // 主视觉：低机位仰拍（镜头在膝盖高度）
  hero: [1.7, 0.55, 4.6],
  // 二次元头部原型（F1）
  anime: [0, 1.72, 1.55],
  anime34: [0.95, 1.72, 1.25],
  animeside: [1.55, 1.72, 0.05],
  // G1：VRM 底模（主视觉 / 脸部特写）
  vrm: [0.95, 0.5, 3.25],
  vrmface: [0.05, 1.15, 1.75],
  vrmface34: [-0.95, 1.15, 1.45],
}
const VRM_VIEW = (v: View) => v === 'vrm' || v === 'vrmface' || v === 'vrmface34'
const VRM_FACE_Y = 1.13
/** VRM 循环出招（?attack=1）：每招之间留一段架势 */
const VRM_ATTACK_ON = param('attack') === '1'
/** 单人出招时在命中点放一个挨打的对手（?foe=1），离出手的人多远（米） */
const FOE = param('foe') === '1'
const FOE_Z: Record<VrmGear, number> = {
  murmillo: 1.35,
  thraex: 1.3,
  barbarian: 1.45,
  hoplo: 1.7,
  veles: 2.1,
  archer: 2.1,
  pugil: 1.25,
}
const SINGLE_GEAR = (param('gear') as VrmGear | null) ?? 'murmillo'
/** 对打的两人整体绕竖轴转多少（?vsa=，弧度）：竖屏时把两人沿纵深摆开，人能拍大一点 */
const VS_ANGLE = Number(param('vsa') ?? 0)
function vsSpot(i: number): [number, number, number] {
  const x = i ? 0.7 : -0.7
  const z = i ? -0.1 : 0.1
  const c = Math.cos(VS_ANGLE)
  const s = Math.sin(VS_ANGLE)
  return [x * c + z * s, 0, -x * s + z * c]
}
/** 竞技场（?arena=1）：J1 场景；&grid=1 显示格子层，&mood=0..1 看台情绪，&n=3|6 每队几个人 */
const ARENA = param('arena') === '1'
const arenaInside = (x: number, y: number) =>
  insideArena(x, y, GAME_CONSTANTS.GRID_SIZE_DEFAULT[0], GAME_CONSTANTS.GRID_SIZE_DEFAULT[1])
/** 两队站位（格子坐标）：蓝队在 −X 半场、红队在 +X 半场，三人一组再往后排三人 */
const ARENA_SPOTS: Record<'blue' | 'red', [number, number][]> = {
  blue: [
    [7, 6],
    [6, 9],
    [5, 4],
    [3, 7],
    [3, 10],
    [4, 2],
  ],
  red: [
    [12, 7],
    [13, 4],
    [14, 9],
    [16, 6],
    [16, 10],
    [15, 2],
  ],
}
const ARENA_GEARS: Record<'blue' | 'red', VrmGear[]> = {
  blue: ['murmillo', 'thraex', 'archer', 'pugil', 'veles', 'hoplo'],
  red: ['barbarian', 'hoplo', 'veles', 'thraex', 'murmillo', 'archer'],
}

/** 竞技场取景（&fit=1）：框住场上每个人（站位 ± 0.8 米、高 2.1 米），手机竖屏用 */
const fighterBox = (cell: [number, number]) => {
  const [x, , z] = cellToWorld(...cell)
  return new THREE.Box3(
    new THREE.Vector3(x - 0.7, 0, z - 0.7),
    new THREE.Vector3(x + 0.7, 2.0, z + 0.7),
  )
}
/**
 * 出招特写演示（&duel=1）：蓝方第一个人每 DUEL_CYCLE 秒对红方第一个人出一招（红方那人挪到身前一格）。
 * 镜头：出手前 0.15 秒已经推到两人（推近用 0.35 秒缓动），收招 0.3 秒后用 0.45 秒拉回全景。
 */
/** 竞技场默认机位（不带 vcam）：从看台一侧斜着往下看 */
const ARENA_CAM: [number, number, number] =
  window.innerHeight > window.innerWidth ? [-14, 12, 0.1] : [-5, 11, 12]
/** 镜头被看台挡时从 40° 往上加俯角（和战斗页一样） */
const ARENA_PITCHES = [40, 45, 50, 55, 60, 65, 70, 75, 80, 85].map((d) => (d * Math.PI) / 180)
const DUEL = param('duel') === '1'
const DUEL_CYCLE = 3.2
const DUEL_START = 1.2
const DUEL_GEAR: VrmGear = 'murmillo'
const arenaSpot = (side: 'blue' | 'red', i: number): [number, number] =>
  DUEL && side === 'red' && i === 0 ? [9, 6] : ARENA_SPOTS[side][i]
function arenaBoxes() {
  const n = Number(param('n') ?? 3)
  return (['blue', 'red'] as const).flatMap((side) =>
    ARENA_SPOTS[side].slice(0, n).map((_, i) => fighterBox(arenaSpot(side, i))),
  )
}
const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
function duelFocus() {
  if (!DUEL) return null
  const spec = VRM_ATTACK[DUEL_GEAR]
  const t = vrmTime(performance.now() / 1000) - DUEL_START
  let u = ((t % DUEL_CYCLE) + DUEL_CYCLE) % DUEL_CYCLE
  if (u > DUEL_CYCLE - 0.8) u -= DUEL_CYCLE
  const full = spec.strikeFrom * spec.dur - 0.15
  const back = spec.dur + 0.3
  const w = u < back ? ease((u - (full - 0.35)) / 0.35) : 1 - ease((u - back) / 0.45)
  return { boxes: [fighterBox(arenaSpot('blue', 0)), fighterBox(arenaSpot('red', 0))], w }
}

function ArenaTeams() {
  const n = Number(param('n') ?? 3)
  return (
    <>
      {(['blue', 'red'] as const).flatMap((side) =>
        ARENA_GEARS[side].slice(0, n).map((g, i) => {
          const [x, , z] = cellToWorld(...arenaSpot(side, i))
          const striker = DUEL && side === 'blue' && i === 0
          const victim = DUEL && side === 'red' && i === 0
          return (
            <VrmFighter
              key={side + i}
              instance={`${side}-${g}`}
              gear={g}
              url={vrmUrl(LINEUP_MALE.includes(g) ? 'HairSample_Male' : 'E')}
              team={side === 'blue' ? TEAM_BLUE : TEAM_RED}
              position={[x, 0, z]}
              halo
              attack={
                striker
                  ? {
                      cycle: DUEL_CYCLE,
                      offset: -DUEL_START,
                      impact: true,
                      push: false,
                      time: vrmTime,
                    }
                  : undefined
              }
              hurt={
                victim
                  ? {
                      cycle: DUEL_CYCLE,
                      at: DUEL_START + VRM_ATTACK[DUEL_GEAR].hit * VRM_ATTACK[DUEL_GEAR].dur,
                      time: vrmTime,
                    }
                  : undefined
              }
              // 面朝对面半场，再往镜头方向偏一点（对打的两人正对着）
              rotationY={
                striker
                  ? Math.PI / 2
                  : victim
                    ? -Math.PI / 2
                    : side === 'blue'
                      ? Math.PI / 2 - 0.45
                      : -Math.PI / 2 + 0.45
              }
            />
          )
        }),
      )}
    </>
  )
}

/** 干净画面（?clean=1）：不显示标题和操作面板，交付截图用 */
const CLEAN = param('clean') === '1'
const VRM_CYCLE = 2.0
/** 列队出招时整排转向（弧度，?ry=）：侧过身往右出手，脸还看得到 */
const VRM_RY = Number(param('ry') ?? (VRM_ATTACK_ON ? 0.8 : 0))
const vrmTime = (clock: number) => (typeof window.__wsTime === 'number' ? window.__wsTime : clock)
/** 底模文件：单字母 = AvatarSample_X，其余是文件名 */
/** 七人排：男底模穿这四个流派，其余女底模 */
const LINEUP_MALE: VrmGear[] = ['murmillo', 'barbarian', 'hoplo', 'pugil']
/** ?only=thraex,hoplo 只排这几个（手机横滑一屏 2~3 人的截图用） */
const LINEUP_GEARS: VrmGear[] =
  (new URLSearchParams(location.search).get('only')?.split(',') as VrmGear[] | undefined) ??
  VRM_GEARS
const vrmUrl = (b: string) =>
  `${import.meta.env.BASE_URL}models/${b.length === 1 ? `AvatarSample_${b}` : b}.vrm`
/** 截图取景：?vcam=x,y,z&vt=目标高度 */
const VCAM = param('vcam')?.split(',').map(Number) as [number, number, number] | undefined
const VT = param('vt') ? Number(param('vt')) : undefined
const ANIME_VIEW = (v: View) => v === 'anime' || v === 'anime34' || v === 'animeside'
const FACE_VIEW = (v: View) => v === 'face' || v === 'face34' || ANIME_VIEW(v)
const URL_VIEW = (v: View) => FACE_VIEW(v) || v === 'hero' || VRM_VIEW(v)
/** 列队：选人界面式的半圆；battle = 战斗距离的 45° 俯视 */
const ROW = param('row') === '1'
/** 截图验收用：?hair=long|short|bun|braids|bald|mohawk、?beard=none|stubble|goatee|full 覆盖样本的发型胡子 */
const LOOK_OVERRIDE: Partial<FighterLook> = {
  ...(param('hair') ? { hairStyle: param('hair') as FighterLook['hairStyle'] } : {}),
  ...(param('beard') ? { beard: param('beard') as FighterLook['beard'] } : {}),
}

function lineupCam(battle: boolean): [number, number, number] {
  // 竖屏装不下半圆，镜头退远一点
  const narrow = window.innerWidth < window.innerHeight
  if (battle) return narrow ? [0, 11, 11] : [0, 8.5, 8.5]
  if (ROW) return narrow ? [0, 1.2, 24] : [0, 1.0, 13.5]
  return narrow ? [0, 2.4, 15] : [0, 1.9, 10]
}

/** 7 个流派站成半圆，都朝着镜头；?row=1 时一字排开、全朝正前（剪影测试、流派对照图用） */
function arcSpot(i: number, n: number): { position: [number, number, number]; rotationY: number } {
  if (ROW) return { position: [(i - (n - 1) / 2) * 1.25, 0, 0], rotationY: 0 }
  const a = ((i - (n - 1) / 2) / (n - 1)) * 1.9
  const R = 4
  return { position: [Math.sin(a) * R, 0, R * 0.55 - Math.cos(a) * R], rotationY: -a * 0.6 }
}

function Ground({ y = 0 }: { y?: number }) {
  const tex = useMemo(() => {
    const t = sandTexture().clone()
    t.repeat.set(36, 36)
    t.needsUpdate = true
    return t
  }, [])
  // 沙地不吃光照：颜色按设计稿直出（#E9D3A8）；影子是叠在上面的一层冷紫半透明
  return (
    <group position-y={y}>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[90, 64]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.002} receiveShadow>
        <circleGeometry args={[14, 48]} />
        <shadowMaterial color="#5A3E6A" opacity={0.38} />
      </mesh>
    </group>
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
  if (param('anim') === '1') return <AnimDemo />
  if (param('battle3d') === '1') return <BattleHarness />
  return <Workshop />
}

function Workshop() {
  const i18n = useI18n()
  const { t } = i18n
  const quality = useGraphicsStore((s) => s.quality)
  const setQuality = useGraphicsStore((s) => s.setQuality)

  const [mode, setMode] = useState<'single' | 'lineup'>(() =>
    param('mode') === 'lineup' ? 'lineup' : 'single',
  )
  const [seed, setSeed] = useState(() => Number(param('seed') ?? 7))
  const [culture, setCulture] = useState<string>(() => param('culture') ?? CULTURES[0].name)
  const [weapon, setWeapon] = useState<WeaponType>(
    () => WEAPONS.find((w) => w.type === param('weapon'))?.type ?? 'Shield',
  )
  const [rare, setRare] = useState<RareType>(
    () => RARES.find((r) => r.type === param('rare'))?.type ?? '天才',
  )
  const [female, setFemale] = useState(() => param('female') === '1')
  const [anim, setAnim] = useState<Anim>(() => {
    const a = param('anim') as Anim | null
    return a && ANIMS.includes(a) ? a : 'hero'
  })
  const [view, setView] = useState<View>(() => {
    const v = param('view') as View | null
    return v && ((VIEWS as readonly View[]).includes(v) || URL_VIEW(v)) ? v : 'q'
  })
  /** 逐帧：null = 循环播放；0~1 = 钉在这一个循环里的这个位置 */
  const [scrub, setScrub] = useState<number | null>(() => {
    const t = param('t')
    return t === null ? null : clamp01(Number(t))
  })
  // 逐帧截图：脚本把 window.__wsTime 设成秒数，画面就钉在那个时刻（GIF、慢放帧都这么拍）
  const timeOf = (time: number) =>
    typeof window.__wsTime === 'number'
      ? window.__wsTime
      : scrub === null
        ? time
        : scrub * CYCLE[anim]
  // 阵营色（?team=blue|red）与剪影测试（?silhouette=1）只走地址栏，截图验收用
  const team: 'blue' | 'red' = param('team') === 'red' ? 'red' : 'blue'
  const silhouette = param('silhouette') === '1'
  const battleCam = param('cam') === 'battle'

  const single = useMemo(
    () => ({ ...sampleLook({ seed, culture, rare, female }), team, ...LOOK_OVERRIDE }),
    [seed, culture, rare, female, team],
  )
  const lineup = useMemo(
    () =>
      WEAPONS.map((w, i) => ({
        weapon: w.type,
        look: {
          ...sampleLook({
            seed: seed * 31 + i,
            rare: RARES[(seed + i) % RARES.length].type,
            female: (seed + i) % 4 === 0,
          }),
          team,
        },
      })),
    [seed, team],
  )

  return (
    <main className="flex h-dvh flex-col bg-sand-950 text-parchment-100 lg:flex-row">
      <div className="relative min-h-0 flex-1">
        <SceneCanvas
          key={`${mode}-${view}-${FACE_VIEW(view) ? single.height : 0}`}
          quality={quality}
          silhouette={silhouette}
          anime={mode === 'single' && VRM_VIEW(view)}
          shadowSpan={ARENA ? 20 : 8}
          fogRange={ARENA ? [70, 240] : undefined}
          fov={
            ARENA
              ? Number(param('fov') ?? 50)
              : mode === 'single'
                ? FACE_VIEW(view) || view === 'vrmface' || view === 'vrmface34'
                  ? 20
                  : 30
                : battleCam
                  ? 40
                  : 35
          }
          camera={
            mode === 'single' && VRM_VIEW(view)
              ? (VCAM ?? (ARENA ? ARENA_CAM : SINGLE_CAM[view]))
              : mode === 'single'
                ? FACE_VIEW(view)
                  ? [SINGLE_CAM[view][0], 1.74 * single.height, SINGLE_CAM[view][2]]
                  : (SINGLE_CAM[view].map((v, i) => (i === 2 ? v * FAR + TZ : v * FAR)) as [
                      number,
                      number,
                      number,
                    ])
                : lineupCam(battleCam)
          }
          target={[
            0,
            mode === 'single'
              ? VRM_VIEW(view)
                ? (VT ?? (view === 'vrm' ? 0.72 : VRM_FACE_Y))
                : FACE_VIEW(view)
                  ? 1.72 * single.height
                  : view === 'hero'
                    ? 1.2
                    : 1.05
              : battleCam
                ? 0.3
                : 0.95,
            mode === 'single' ? TZ : 0,
          ]}
          minDistance={FACE_VIEW(view) || VRM_VIEW(view) ? 0.3 : 1.5}
          maxDistance={ARENA ? 90 : mode === 'single' ? 9 : 24}
        >
          {!silhouette && <Ground y={ARENA ? -0.03 : 0} />}
          {ARENA && (
            <Arena
              inside={arenaInside}
              grid={param('grid') === '1'}
              mood={Number(param('mood') ?? 0.4)}
              time={() => vrmTime(performance.now() / 1000)}
            />
          )}
          {ARENA && <ArenaTeams />}
          {ARENA && param('fit') === '1' && (
            <ArenaFit
              boxes={arenaBoxes}
              focus={duelFocus}
              pitches={ARENA_PITCHES}
              allowed={clearShot}
            />
          )}
          <AutoFrame
            enabled={
              mode === 'single'
                ? (!URL_VIEW(view) && anim !== 'hero') || (VRM_VIEW(view) && VRM_ATTACK_ON)
                : battleCam || anim === 'attack'
            }
          />
          {mode === 'single' && VRM_VIEW(view) ? (
            param('lineup') === '1' ? (
              <>
                {LINEUP_GEARS.map((g, i) => (
                  <VrmFighter
                    key={g}
                    gear={g}
                    url={vrmUrl(LINEUP_MALE.includes(g) ? 'HairSample_Male' : 'E')}
                    team={i % 2 ? '#E8343A' : '#2F6BFF'}
                    position={[
                      (i - (LINEUP_GEARS.length - 1) / 2) * (VRM_ATTACK_ON ? 1.35 : 0.95),
                      0,
                      0,
                    ]}
                    rotationY={VRM_RY}
                    attack={
                      VRM_ATTACK_ON
                        ? {
                            cycle: VRM_CYCLE,
                            offset: SYNC ? 0 : -i * 0.27,
                            impact: i === Math.floor(LINEUP_GEARS.length / 2),
                            time: vrmTime,
                          }
                        : undefined
                    }
                  />
                ))}
              </>
            ) : param('vs') === '1' ? (
              // 对打（手机 GIF）：两人面对面，轮流出手
              <>
                {LINEUP_GEARS.slice(0, 2).map((g, i) => (
                  <VrmFighter
                    key={g}
                    gear={g}
                    url={vrmUrl(LINEUP_MALE.includes(g) ? 'HairSample_Male' : 'E')}
                    team={i ? '#E8343A' : '#2F6BFF'}
                    position={vsSpot(i)}
                    rotationY={(i ? -Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35) + VS_ANGLE}
                    attack={{
                      cycle: VRM_CYCLE,
                      offset: -i * (VRM_CYCLE / 2),
                      impact: true,
                      push: i === 0,
                      time: vrmTime,
                    }}
                    hurt={{
                      cycle: VRM_CYCLE,
                      // 对面那个人的命中时刻（它的时间轴错开了 offset）
                      at:
                        VRM_ATTACK[LINEUP_GEARS[1 - i]].hit * VRM_ATTACK[LINEUP_GEARS[1 - i]].dur +
                        (1 - i) * (VRM_CYCLE / 2),
                      time: vrmTime,
                    }}
                  />
                ))}
              </>
            ) : param('duo') === '1' ? (
              <>
                <VrmFighter url={vrmUrl('E')} team="#2F6BFF" position={[-0.55, 0, 0]} />
                <VrmFighter
                  url={vrmUrl('HairSample_Male')}
                  team="#E8343A"
                  position={[0.55, 0, 0]}
                />
              </>
            ) : (
              <>
                <VrmFighter
                  url={vrmUrl(param('base') ?? 'E')}
                  team={team === 'red' ? '#E8343A' : '#2F6BFF'}
                  gear={SINGLE_GEAR}
                  rotationY={Number(param('ry') ?? 0)}
                  attack={
                    VRM_ATTACK_ON
                      ? { cycle: VRM_CYCLE, impact: true, cut: FOE, time: vrmTime }
                      : undefined
                  }
                />
                {VRM_ATTACK_ON && FOE && (
                  // 挨打的对手：另一队颜色，站在命中点那里，面朝出手的人
                  <VrmFighter
                    url={vrmUrl('HairSample_Male')}
                    team={team === 'red' ? '#2F6BFF' : '#E8343A'}
                    gear={SINGLE_GEAR === 'pugil' ? 'murmillo' : 'pugil'}
                    position={[0, 0, FOE_Z[SINGLE_GEAR]]}
                    rotationY={Math.PI}
                    hurt={{
                      cycle: VRM_CYCLE,
                      at: VRM_ATTACK[SINGLE_GEAR].hit * VRM_ATTACK[SINGLE_GEAR].dur,
                      time: vrmTime,
                    }}
                  />
                )}
              </>
            )
          ) : mode === 'single' && ANIME_VIEW(view) ? (
            <AnimeHead y={1.72 * single.height} />
          ) : mode === 'single' ? (
            <FighterModel
              look={single}
              weapon={weapon}
              poseAt={(time) => loopPose(anim, weapon, timeOf(time))}
              hero={FACE_VIEW(view) ? 'portrait' : anim === 'hero'}
              fx={anim === 'attack' ? { dur: attackDur(weapon), impact: true } : undefined}
            />
          ) : (
            lineup.map((f, i) => (
              <FighterModel
                key={i}
                look={f.look}
                weapon={f.weapon}
                {...arcSpot(i, lineup.length)}
                poseAt={(time) => loopPose(anim, f.weapon, timeOf(time) + (SYNC ? 0 : i * 0.23))}
                hero={anim === 'hero'}
                fx={
                  anim === 'attack'
                    ? { dur: attackDur(f.weapon), impact: SYNC && i === 3 }
                    : undefined
                }
              />
            ))
          )}
        </SceneCanvas>
        {!CLEAN && (
          <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
            <h1 className="font-serif text-lg text-parchment-50">{t('workshop.title')}</h1>
            <p className="hidden text-xs text-ink-300 sm:block">{t('workshop.subtitle')}</p>
          </div>
        )}
      </div>

      <aside
        // 面板里全是旧模型的选项：不是 ?legacy=1 就不显示
        hidden={CLEAN || !LEGACY}
        className="max-h-[44dvh] overflow-y-auto border-t border-sand-700 bg-sand-900/95 p-3 lg:max-h-none lg:w-96 lg:border-t-0 lg:border-l"
      >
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

        <Row label={t('workshop.scrub')}>
          <Chip active={scrub === null} onClick={() => setScrub(null)}>
            {t('workshop.play')}
          </Chip>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={scrub ?? 0}
            onChange={(e) => setScrub(Number(e.target.value))}
            aria-label={t('workshop.scrub')}
            className="min-h-10 flex-1 accent-bronze-400"
          />
        </Row>

        {mode === 'single' && (
          <>
            <Row label={t('workshop.view')}>
              {VIEWS.map((v) => (
                <Chip key={v} active={view === v} onClick={() => setView(v)}>
                  {t(`workshop.views.${v}`)}
                </Chip>
              ))}
            </Row>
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
