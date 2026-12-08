// 训练所（角斗士学校）的 3D 小院：夜里，月光 + 火把，斜俯视。
//
// 七块地各按等级长房子（buildings.tsx）；鼠标移上去地上亮金框，点一下交给外面开设施对话框。
// 标牌是叠在房子上方的 HTML（drei Html），由调用方画好传进来 —— 场景不碰 i18n / store。
// 院子里走动、练剑的是玩家自己的斗士（VRM 底模，和战斗、立绘同一套）。

import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'

import type { FacilityKey } from '../../data/facilities'
import { ClipDriver, type Want } from '../anim/driver'
import { clipsReady, loadClips } from '../anim/clips'
import { PostFX } from '../PostFX'
import { textureOf } from './ground'
import { HATCH_PX, OUTLINE_PX, RESOLUTION } from '../toon'
import type { VrmGear } from '../vrm/pose'
import { VrmFighter } from '../vrm/VrmFighter'
import { Facility } from './buildings'
import { C, fogFor, PLOTS, pinTag, toon, YARD } from './look'
import { Box, Bush, Cyl, Cypress, Torch } from './parts'

export interface LudusWalker {
  id: string
  gear: VrmGear
  female: boolean
  look: { skin: string; hair: string }
}

export interface LudusSceneProps {
  levels: Record<FacilityKey, number>
  /** 哪几块地能点（没建的妓院不给点 —— 它要在新档里勾选才有） */
  pickable: readonly FacilityKey[]
  onPick(key: FacilityKey): void
  /** 每块地上方的标牌 */
  label(key: FacilityKey, hover: boolean): ReactNode
  walkers: readonly LudusWalker[]
  quality: 'high' | 'low'
}

// ─── 院子 ─────────────────────────────────────────────────────

function Yard() {
  const dirt = useMemo(() => {
    const t = textureOf('dirt').clone()
    t.repeat.set(6, 4)
    t.needsUpdate = true
    return t
  }, [])
  const mat = useMemo(
    () =>
      new THREE.MeshToonMaterial({
        map: dirt,
        color: '#a8916f',
      }),
    [dirt],
  )
  const W = YARD.x * 2
  const D = YARD.zFront - YARD.zBack
  return (
    <group>
      {/* 院外的地：更暗 */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
        receiveShadow
        material={toon('#1d2342')}
      >
        <planeGeometry args={[160, 120]} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, (YARD.zFront + YARD.zBack) / 2]}
        receiveShadow
        material={mat}
      >
        <planeGeometry args={[W, D]} />
      </mesh>
      {/* 石板路：大门 → 沙场，沙场 → 两侧 */}
      <Box size={[2.6, 0.04, 8]} at={[0, 0.02, 8.6]} color={C.paving} shadow={false} />
      <Box size={[23, 0.04, 2]} at={[0, 0.015, 0.8]} color={C.paving} shadow={false} />
      <Box size={[2, 0.04, 12]} at={[-8.2, 0.016, 0.8]} color={C.paving} shadow={false} />
      <Box size={[2, 0.04, 12]} at={[8.2, 0.016, 0.8]} color={C.paving} shadow={false} />
    </group>
  )
}

const WALL = '#8e8578'
const WALL_DARK = '#6c6458'

function Walls() {
  const { x, zBack, zFront } = YARD
  const H = 2.8
  const T = 0.8
  const torches: [number, number][] = [
    [-12, zBack + 0.6],
    [-4.5, zBack + 0.6],
    [4.5, zBack + 0.6],
    [12, zBack + 0.6],
    [-x + 0.6, -2],
    [x - 0.6, -2],
    [-x + 0.6, 8],
    [x - 0.6, 8],
  ]
  return (
    <group>
      {/* 后墙、两侧墙 */}
      <Box size={[x * 2 + T * 2, H, T]} at={[0, H / 2, zBack - T / 2]} color={WALL} />
      <Box
        size={[x * 2 + T * 2 + 0.2, 0.25, T + 0.2]}
        at={[0, H + 0.12, zBack - T / 2]}
        color={WALL_DARK}
      />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box
            size={[T, H, zFront - zBack + T]}
            at={[s * (x + T / 2), H / 2, (zFront + zBack) / 2]}
            color={WALL}
          />
          <Box
            size={[T + 0.2, 0.25, zFront - zBack + T + 0.2]}
            at={[s * (x + T / 2), H + 0.12, (zFront + zBack) / 2]}
            color={WALL_DARK}
          />
          {/* 前墙：矮一截，免得挡住院子 */}
          <Box
            size={[x - 2.4, 1.1, T]}
            at={[s * (2.4 + (x - 2.4) / 2 + T / 2), 0.55, zFront + T / 2]}
            color={WALL}
          />
          {/* 门楼 */}
          <Box size={[1.4, 4, 1.4]} at={[s * 2.4, 2, zFront + T / 2]} color={WALL_DARK} />
          <Torch at={[s * 2.4, 4, zFront + 1.25]} h={0.5} light power={5} />
        </group>
      ))}
      {/* 门楣 */}
      <Box size={[6.2, 0.7, 1.2]} at={[0, 3.75, zFront + T / 2]} color={WALL} />
      <Box size={[2.4, 0.5, 0.1]} at={[0, 3.75, zFront + T + 0.03]} color={C.gold} shadow={false} />
      {torches.map(([tx, tz], i) => (
        <Torch key={i} at={[tx, H - 0.8, tz]} h={0.6} light={i < 4} power={4} />
      ))}
      {/* 墙外：柏树、远处的城影 */}
      {[-16, -13, -9, -6, 6, 9.5, 13, 16].map((tx, i) => (
        <Cypress key={tx} at={[tx, 0, zBack - 2.2 - (i % 2) * 0.8]} h={4 + (i % 3)} />
      ))}
      {[-26, -21, -15, -8, 0, 7, 14, 20, 26].map((tx, i) => (
        <Box
          key={tx}
          size={[5, 4 + ((i * 7) % 5), 4]}
          at={[tx, (4 + ((i * 7) % 5)) / 2, zBack - 9 - (i % 3) * 2]}
          color="#3a4168"
          shadow={false}
        />
      ))}
    </group>
  )
}

/** 第七格没建妓院时：一口井、几丛灌木；对面也摆一口井和长椅，院子前面不空 */
function Well({ at }: { at: [number, number, number] }) {
  return (
    <group position={at}>
      <Cyl r={0.8} h={0.7} at={[0, 0.35, 0]} color={WALL} seg={10} />
      <Cyl r={0.62} h={0.05} at={[0, 0.7, 0]} color="#22305a" seg={10} />
      <Box size={[0.1, 1.6, 0.1]} at={[-0.7, 0.8, 0]} color={C.woodDark} />
      <Box size={[0.1, 1.6, 0.1]} at={[0.7, 0.8, 0]} color={C.woodDark} />
      <Box size={[1.6, 0.1, 0.1]} at={[0, 1.6, 0]} color={C.woodDark} />
      <Bush at={[1.6, 0, 0.6]} r={0.45} />
      <Bush at={[-1.5, 0, 0.8]} r={0.35} />
    </group>
  )
}

// ─── 斗士 ─────────────────────────────────────────────────────

const vrmUrl = (female: boolean) =>
  `${import.meta.env.BASE_URL}models/${female ? 'AvatarSample_E' : 'HairSample_Male'}.vrm`

/** 走一圈的椭圆（绕着沙场、在房子里侧） */
const LOOP = { x: PLOTS.arena.x, z: PLOTS.arena.z, rx: 7.7, rz: 5.5 }
/** 走路片段一个循环（两步）走多远（米） */
const WALK = { clip: 'Walk_Loop', cycle: 40 / 30, stride: 1.45 }
const WALK_SPEED = WALK.stride / WALK.cycle
/** 走多久、停多久（秒） */
const LEG = { walk: 9, rest: 3.5 }

const SWORD_DRILL = ['Sword_Regular_C']
const DRILL: Partial<Record<VrmGear, string[]>> = {
  pugil: ['Punch_Jab', 'Punch_Cross'],
  archer: [],
}
const IDLE: Record<VrmGear, string> = {
  murmillo: 'Sword_Idle',
  thraex: 'Sword_Idle',
  barbarian: 'Sword_Idle',
  hoplo: 'Sword_Idle',
  veles: 'Sword_Idle',
  archer: 'Idle_Loop',
  pugil: 'Idle_Loop',
}

function Walker({
  w,
  index,
  trainAt,
}: {
  w: LudusWalker
  index: number
  /** 有训练场时第一个人在木人前练，这是他站的地方和面朝的方向 */
  trainAt?: { x: number; z: number; face: number }
}) {
  const place = useRef<THREE.Group>(null)
  const clock = useRef(index * 2.3)
  const [ready, setReady] = useState(clipsReady())
  useEffect(() => {
    if (!ready) void loadClips().then(() => setReady(true))
  }, [ready])
  const driver = useMemo(() => new ClipDriver(), [])
  const dir = index % 2 ? -1 : 1
  const want = useRef<Want | null>(null)

  useFrame((_, dt) => {
    clock.current += Math.min(dt, 0.1)
    const t = clock.current
    const g = place.current
    if (trainAt) {
      const moves = DRILL[w.gear] ?? SWORD_DRILL
      g?.position.set(trainAt.x, 0, trainAt.z)
      if (g) g.rotation.y = trainAt.face
      if (!moves.length) {
        want.current = { clip: IDLE[w.gear], time: t, loop: true, fade: 0.3 }
        return
      }
      // 练一招、喘两秒、再练下一招
      const span = 3.2
      const round = Math.floor(t / span)
      const u = t - round * span
      const clip = moves[round % moves.length]
      want.current =
        u < 2.1
          ? { clip, time: u, key: round, fade: 0.2 }
          : { clip: IDLE[w.gear], time: t, loop: true, fade: 0.35 }
      return
    }
    // 走 LEG.walk 秒、停 LEG.rest 秒；路程只在走的时候累加
    const period = LEG.walk + LEG.rest
    const laps = Math.floor(t / period)
    const inLeg = t - laps * period
    const walked = (laps * LEG.walk + Math.min(inLeg, LEG.walk)) * WALK_SPEED
    // 椭圆周长近似
    const per =
      Math.PI *
      (3 * (LOOP.rx + LOOP.rz) - Math.sqrt((3 * LOOP.rx + LOOP.rz) * (LOOP.rx + 3 * LOOP.rz)))
    const a0 = (index / 4) * Math.PI * 2 + 0.6
    const a = a0 + dir * (walked / per) * Math.PI * 2
    const x = LOOP.x + Math.cos(a) * LOOP.rx
    const z = LOOP.z + Math.sin(a) * LOOP.rz
    if (g) {
      g.position.set(x, 0, z)
      // 切线方向
      const tx = -Math.sin(a) * LOOP.rx * dir
      const tz = Math.cos(a) * LOOP.rz * dir
      g.rotation.y = Math.atan2(tx, tz)
    }
    const moving = inLeg < LEG.walk
    want.current = moving
      ? {
          clip: WALK.clip,
          time: (walked / WALK.stride) * WALK.cycle,
          loop: true,
          fade: 0.3,
        }
      : { clip: IDLE[w.gear], time: t, loop: true, fade: 0.4 }
  })

  const clip = useMemo(
    () => () => (ready && want.current ? driver.update(clock.current, want.current) : null),
    [driver, ready],
  )
  const time = useMemo(() => () => clock.current, [])
  if (!ready) return null
  return (
    <VrmFighter
      url={vrmUrl(w.female)}
      instance={`ludus-${w.id}`}
      look={w.look}
      gear={w.gear}
      team="#2F6BFF"
      fluid
      time={time}
      clip={clip}
      placeRef={place}
    />
  )
}

// ─── 镜头 ─────────────────────────────────────────────────────

/** 看的方向固定（斜俯 50°、正对大门），距离按画面宽高算到整座院子刚好装下 */
const ELEV = (44 * Math.PI) / 180
const TARGET = new THREE.Vector3(0, 0, 0.6)

/**
 * 画面上下被界面占掉的部分（占屏高的比例）：顶上一条资源栏，底下今日赛程。
 * 院子画在中间那一段里，用 setViewOffset 把画面整体往上挪，不改镜头角度。
 */
const BAND = { top: 0.09, bottom: 0.24 }
/** 手机竖屏：顶上的资源、日子占得多；院子侧过来看（长边竖着），整屏才装得下 */
const BAND_TALL = { top: 0.3, bottom: 0.12 }

interface Fit {
  dist: number
  /** 镜头方位角：0 = 从大门那边看，π/2 = 从右侧墙看（竖屏） */
  az: number
  band: { top: number; bottom: number }
}

function useFit(): Fit {
  const size = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  return useMemo(() => {
    const aspect = size.width / Math.max(1, size.height)
    const v = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
    const tall = aspect < 0.85
    const band = tall ? BAND_TALL : BAND
    const frac = 1 - band.top - band.bottom
    // 横着看：横向装下 ±17.6 米，纵向把斜看压扁后的院子塞进中间那一段；
    // 竖屏侧着看：横向是院子的进深，纵向是院子的长边
    const dist = tall
      ? Math.max(14.5 / (v * aspect), 18.5 / (v * frac))
      : Math.max(17.6 / (v * aspect), 10.6 / (v * frac))
    return { dist, az: tall ? Math.PI / 2 : 0, band }
  }, [size, camera.fov])
}

function Rig() {
  const { dist, az, band } = useFit()
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const controls = useThree((s) => s.controls) as unknown as { update(): void } | null
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    // 雾按镜头距离算：院子里清清楚楚，墙外远处的城影才融进夜色（竖屏镜头拉得远，固定距离的雾会把整院吞掉）
    fogFor(scene, dist)
  }, [scene, dist])
  useEffect(() => {
    const flat = Math.cos(ELEV) * dist
    camera.position.set(
      TARGET.x + Math.sin(az) * flat,
      TARGET.y + Math.sin(ELEV) * dist,
      TARGET.z + Math.cos(az) * flat,
    )
    camera.lookAt(TARGET)
    // 中间那一段的中心对到院子中心：画面往上挪 (bottom - top) / 2 个屏高
    const shift = ((band.bottom - band.top) / 2) * size.height
    camera.setViewOffset(size.width, size.height, 0, shift, size.width, size.height)
    camera.updateProjectionMatrix()
    controls?.update()
  }, [camera, controls, dist, az, band, size])
  return (
    <OrbitControls
      makeDefault
      target={TARGET}
      enablePan={false}
      minDistance={dist * 0.55}
      maxDistance={dist * 1.08}
      minPolarAngle={0.45}
      maxPolarAngle={1.1}
      minAzimuthAngle={az - 0.5}
      maxAzimuthAngle={az + 0.5}
      enableDamping
      rotateSpeed={0.5}
    />
  )
}

function OutlineSync() {
  useFrame(({ gl }) => {
    gl.getDrawingBufferSize(RESOLUTION.value)
    OUTLINE_PX.value = 2.5 * gl.getPixelRatio()
    HATCH_PX.value = 5 * gl.getPixelRatio()
  })
  return null
}

/**
 * 标牌是画布外面的一层普通 DOM：每帧把每块地上方那个点投到屏幕上，直接改 transform。
 * （drei 的 Html 每个标牌开一个 React root，React 19 下第一个偶尔渲染成空的。）
 */
const ANCHOR = new THREE.Vector3()
function Project({
  tags,
}: {
  tags: React.RefObject<Partial<Record<FacilityKey, HTMLDivElement | null>>>
}) {
  useFrame(({ camera, size }) => {
    for (const k of ORDER) {
      const el = tags.current[k]
      if (!el) continue
      const p = PLOTS[k]
      // 钉在地块前沿：标牌像门前的名牌，不盖住房子本身（沙场钉在场心，那里是空的）
      const front = k === 'arena' ? 0 : p.d / 2
      ANCHOR.set(p.x, 0, p.z + front).project(camera)
      pinTag(
        el,
        ((ANCHOR.x + 1) / 2) * size.width,
        ((1 - ANCHOR.y) / 2) * size.height,
        k === 'arena' ? -50 : -40,
      )
    }
  })
  return null
}

// ─── 整体 ─────────────────────────────────────────────────────

const ORDER: FacilityKey[] = [
  'seating',
  'training',
  'infirmary',
  'arena',
  'kitchen',
  'smithy',
  'brothel',
]

export function LudusScene({ levels, pickable, onPick, label, walkers, quality }: LudusSceneProps) {
  const [hover, setHover] = useState<FacilityKey | null>(null)
  const tags = useRef<Partial<Record<FacilityKey, HTMLDivElement | null>>>({})
  const high = quality === 'high'
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : ''
    return () => {
      document.body.style.cursor = ''
    }
  }, [hover])

  const trainLv = levels.training ?? 0
  const t = PLOTS.training
  const trainAt = trainLv > 0 ? { x: t.x - 1.2 + 0.95, z: t.z + 0.6 + 0.55, face: -2.1 } : undefined
  const shown = walkers.slice(0, high ? 4 : 2)

  const over = (k: FacilityKey) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    setHover(k)
  }
  const out = (k: FacilityKey) => () => setHover((h) => (h === k ? null : h))
  const click = (k: FacilityKey) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    // 拖着转镜头松手不算点
    if (e.delta > 6) return
    onPick(k)
  }

  return (
    <div className="absolute inset-0">
      <Canvas
        shadows
        dpr={high ? [1, 2] : [1, 1.5]}
        camera={{ position: [0, 30, 26], fov: 30, near: 0.5, far: 260 }}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping
        }}
        onPointerMissed={() => setHover(null)}
      >
        <OutlineSync />
        <color attach="background" args={['#0c1130']} />
          {/* 夜：冷蓝天光 + 一颗偏冷的月亮（从左前上方，房子正面受光，影子往后倒） */}
        <hemisphereLight args={['#6f80d0', '#1c1834', 0.75]} />
        <directionalLight
          position={[-14, 26, 16]}
          intensity={1.25}
          color="#b9c8ff"
          castShadow
          shadow-mapSize-width={high ? 2048 : 1024}
          shadow-mapSize-height={high ? 2048 : 1024}
          shadow-camera-left={-26}
          shadow-camera-right={26}
          shadow-camera-top={22}
          shadow-camera-bottom={-22}
          shadow-camera-far={90}
          shadow-bias={-0.0008}
          shadow-normalBias={0.04}
        />
        <Rig />
        <Yard />
        <Walls />
        {(levels.brothel ?? 0) <= 0 && <Well at={[PLOTS.brothel.x, 0, PLOTS.brothel.z]} />}
        <Well at={[-PLOTS.brothel.x, 0, PLOTS.brothel.z]} />

        {ORDER.map((k) => {
          const p = PLOTS[k]
          const lv = levels[k] ?? 0
          const can = pickable.includes(k)
          if (k === 'brothel' && lv <= 0) return null
          return (
            <group
              key={k}
              position={[p.x, 0, p.z]}
              onPointerOver={can ? over(k) : undefined}
              onPointerOut={can ? out(k) : undefined}
              onClick={can ? click(k) : undefined}
            >
              {/* 点击区：整块地（看不见） */}
              {can && (
                <mesh position={[0, 1, 0]} visible={false}>
                  <boxGeometry args={[p.w, 2, p.d]} />
                </mesh>
              )}
              <Facility k={k} level={lv} hover={hover === k} />
            </group>
          )
        })}

        {shown.map((w, i) => (
          <Walker key={w.id} w={w} index={i} trainAt={i === 0 ? trainAt : undefined} />
        ))}

        <Project tags={tags} />
        <PostFX high={high} />
      </Canvas>
      {/* 标牌层：远的先画，近的压在上面 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {ORDER.filter(
          (k) => pickable.includes(k) && !(k === 'brothel' && (levels.brothel ?? 0) <= 0),
        ).map((k) => (
          <div
            key={k}
            ref={(el) => {
              tags.current[k] = el
            }}
            className="pointer-events-auto absolute left-0 top-0"
            style={{ visibility: 'hidden', zIndex: hover === k ? 20 : 1 + ORDER.indexOf(k) }}
            onPointerEnter={() => setHover(k)}
            onPointerLeave={() => setHover((h) => (h === k ? null : h))}
          >
            {label(k, hover === k)}
          </div>
        ))}
      </div>
    </div>
  )
}
