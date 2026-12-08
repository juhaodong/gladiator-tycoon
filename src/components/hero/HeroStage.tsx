// 界面里的 3D 立绘：透明底的小画布，只站一个人。
//
// 动作用战斗里同一套动画片段（scene/anim）：待机架势循环，每隔几秒耍一下招式再收回来，
// 手和武器的握法也就和战斗里一模一样（静态亮相姿势是手摆的，盾和剑容易「捏在指尖」）。
// 片段还没加载好时先站亮相姿势。
//
// 光照照 SceneCanvas 的 anime 档（MToon 底模），但不画天空、不开后期——背景要透明。

import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

import { ClipDriver, type Want } from '../../scene/anim/driver'
import { clipDuration, clipsReady, loadClips } from '../../scene/anim/clips'
import { HATCH_PX, OUTLINE_PX, RESOLUTION } from '../../scene/toon'
import type { VrmGear } from '../../scene/vrm/pose'
import { VrmFighter } from '../../scene/vrm/VrmFighter'

/** 战斗里男底模穿这四个流派，其余女底模（和 Battle3D 一致）；立绘按斗士本人的性别选 */
const MALE: VrmGear[] = ['murmillo', 'barbarian', 'hoplo', 'pugil']
const heroVrmUrl = (female: boolean) =>
  `${import.meta.env.BASE_URL}models/${female ? 'AvatarSample_E' : 'HairSample_Male'}.vrm`

const TEAM_HEX = { blue: '#2F6BFF', red: '#E8343A' } as const

/** 定在某个片段的某一刻当架势（在那一刻前后轻轻晃，像在喘气） */
interface Hold {
  clip: string
  at: number
}

/**
 * 待机架势。和战斗里不同：立绘要一直摆着架势，不能垂手站——
 * 剑盾和双手剑定在格挡架势，拳斗士抬拳护脸（Punch_Enter）。
 */
const IDLE: Record<VrmGear, string | Hold> = {
  // 格挡片段 0.5 秒处正好是剑横在身前、盾收在身侧的架势，脸露得出来
  // （举盾待机 Idle_Shield_Loop 每隔几秒把盾抬到脸前，立绘上就只剩一面盾）
  murmillo: { clip: 'Sword_Block', at: 0.5 },
  thraex: { clip: 'Sword_Block', at: 0.5 },
  barbarian: { clip: 'Sword_Block', at: 0.5 },
  hoplo: { clip: 'Sword_Block', at: 0.5 },
  veles: 'Sword_Idle',
  archer: 'Idle_Loop',
  // 抬拳片段的最后一帧 = 双拳护脸
  pugil: { clip: 'Punch_Enter', at: 0.82 },
}
/** 女底模个子小、手臂短，同一刻的护脸会把整张脸挡住：抬拳停得早一点 */
const IDLE_FEMALE: Partial<Record<VrmGear, Hold>> = {
  pugil: { clip: 'Punch_Enter', at: 0.3 },
}

/**
 * 隔一阵耍的招式：只用原地的片段（Sword_B 之类跨步的会走出画框；
 * Sword_Attack 的蓄力是背身下蹲，立绘里像摔倒）。弓手和投枪手没有合适的，只待机。
 */
// 持剑的几位不耍招：库里的剑招开头都是直立站姿（Sword_Block）或背对镜头（Sword_Regular_A），
// 在立绘里看着像突然泄了架势
const FLOURISH: Partial<Record<VrmGear, string[]>> = {
  pugil: ['Punch_Jab', 'Punch_Cross'],
}
/** 两次耍招之间待机多久（秒） */
const IDLE_SPAN = 4.5

/** 取景：全身（主页立绘）/ 半身（卡片） */
export type HeroFraming = 'full' | 'bust'
const FRAMING: Record<
  HeroFraming,
  { pos: [number, number, number]; look: [number, number, number]; fov: number }
> = {
  // 微仰：镜头比腰略高、看向胸口，人显得高大
  full: { pos: [0.6, 0.75, 4.6], look: [0.05, 0.9, 0], fov: 26 },
  bust: { pos: [0.4, 1.3, 2.4], look: [0.02, 1.22, 0], fov: 22 },
}

function OutlineSync({ look }: { look: [number, number, number] }) {
  useFrame(({ gl, camera }) => {
    gl.getDrawingBufferSize(RESOLUTION.value)
    OUTLINE_PX.value = 2.5 * gl.getPixelRatio()
    HATCH_PX.value = 5 * gl.getPixelRatio()
    camera.lookAt(...look)
  })
  return null
}

/** 这一刻该播什么：待机 IDLE_SPAN 秒 → 耍一招 → 回待机，招式轮换 */
function idleAt(idle: string | Hold, t: number): Want {
  if (typeof idle === 'string') return { clip: idle, time: t, loop: true, fade: 0.35 }
  // 0.5 Hz 来回晃 0.05 秒：架势不变，但人是活的
  return { clip: idle.clip, time: idle.at - 0.05 + 0.05 * Math.sin(t * Math.PI), fade: 0.35 }
}

function wantAt(
  gear: VrmGear,
  t: number,
  over?: { idle?: string; moves?: string[] },
  female?: boolean,
): Want {
  const idle = over?.idle ?? (female ? IDLE_FEMALE[gear] : undefined) ?? IDLE[gear]
  const moves = over?.moves ?? FLOURISH[gear]
  if (!moves?.length) return idleAt(idle, t)
  const lens = moves.map((m) => clipDuration(m) || 1)
  const cycle = lens.reduce((a, l) => a + IDLE_SPAN + l, 0)
  let u = t % cycle
  const round = Math.floor(t / cycle)
  for (let i = 0; i < moves.length; i++) {
    if (u < IDLE_SPAN) return idleAt(idle, t)
    u -= IDLE_SPAN
    if (u < lens[i]) return { clip: moves[i], time: u, key: `${round}-${i}`, fade: 0.2 }
    u -= lens[i]
  }
  return idleAt(idle, t)
}

interface Props {
  gear: VrmGear
  team?: keyof typeof TEAM_HEX
  framing?: HeroFraming
  className?: string
  /** 拍静态图用：定格在待机架势，保留绘制缓冲区 */
  still?: boolean
  /** 身体朝向（弧度）：默认微侧，3/4 角度比正面有架势 */
  turn?: number
  /** 调动作用：换待机片段 / 耍招片段 */
  over?: { idle?: string; moves?: string[] }
  /** 女底模还是男底模；不给就按流派默认（和战斗里一致） */
  female?: boolean
  /** 本人的肤色（乘到底模上的颜色）和发色，见 hero/look.ts */
  look?: { skin: string; hair: string }
  /** 拍照用（still 时）：人和片段都就位后交出画布和脸在画面里的位置（0..1），只调一次 */
  onShot?: (canvas: HTMLCanvasElement, face: { x: number; y: number }) => void
  /** 画布像素比（拍照时定死，免得随屏幕变） */
  dpr?: number
  /**
   * 模型实例名前缀。同一份 VRM 场景只能挂在一块画布上，两块画布同时站同一个人
   * （主页立绘 + 屏幕外拍头像）必须各用各的实例，否则后挂的会把人从先挂的画布里抢走。
   */
  slot?: string
}

export function HeroStage({
  gear,
  team = 'blue',
  framing = 'full',
  className,
  still,
  turn = 0.45,
  over,
  female = !MALE.includes(gear),
  look,
  onShot,
  dpr,
  slot = 'hero',
}: Props) {
  const f = FRAMING[framing]
  const [ready, setReady] = useState(clipsReady())
  useEffect(() => {
    if (!ready) void loadClips().then(() => setReady(true))
  }, [ready])
  const driver = useMemo(() => new ClipDriver(), [])
  const clock = useRef(0)
  // 片段库没加载好时返回 null：VrmFighter 照旧摆亮相姿势
  const clip = useMemo(
    () => () =>
      ready ? driver.update(clock.current, wantAt(gear, clock.current, over, female)) : null,
    [driver, gear, ready, over, female],
  )
  const time = useMemo(() => () => clock.current, [])
  return (
    <Canvas
      className={className}
      dpr={dpr ?? [1, 2]}
      camera={{ position: f.pos, fov: f.fov, near: 0.1, far: 50 }}
      gl={{ alpha: true, antialias: true, preserveDrawingBuffer: !!still }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NoToneMapping
        gl.setClearColor(0x000000, 0)
      }}
    >
      <Clock clock={clock} still={still} />
      {onShot && ready && <Shot onShot={onShot} />}
      <OutlineSync look={f.look} />
      <hemisphereLight args={['#C8D8FF', '#8C7A80', 1.1]} />
      <directionalLight position={[7.1, 5.7, 4.1]} intensity={1.9} color="#fff1de" />
      {/* 背后一道冷蓝轮廓光，深色界面上人不会糊进底色 */}
      <directionalLight position={[-4, 3, -5]} intensity={1.4} color="#7FA6FF" />
      <VrmFighter
        url={heroVrmUrl(female)}
        instance={`${slot}-${gear}-${team}-${look ? `${look.skin}${look.hair}` : ''}`}
        look={look}
        gear={gear}
        team={TEAM_HEX[team]}
        rotationY={turn}
        fluid={!still}
        time={time}
        clip={clip}
      />
    </Canvas>
  )
}

/** 场景里出现斗士后再等几帧（装备、片段姿势、描边都落定）再交出画布 */
type ShotFn = (canvas: HTMLCanvasElement, face: { x: number; y: number }) => void

function Shot({ onShot }: { onShot: ShotFn }) {
  const state = useRef({ frames: 0, done: false })
  useFrame(({ gl, scene, camera }) =>
    advanceShot(state.current, gl.domElement, scene, camera, onShot),
  )
  return null
}

const FACE_TMP = new THREE.Vector3()

function advanceShot(
  st: { frames: number; done: boolean },
  canvas: HTMLCanvasElement,
  scene: THREE.Scene,
  camera: THREE.Camera,
  onShot: ShotFn,
) {
  if (st.done) return
  let head: THREE.Object3D | undefined
  scene.traverse((o) => {
    // VRoid 底模的头骨名；脸的中心在头骨原点（下巴根）往上约 8 cm
    if (!head && o.name === 'J_Bip_C_Head') head = o
  })
  if (!head) return
  if (++st.frames < 6) return
  st.done = true
  head.getWorldPosition(FACE_TMP)
  FACE_TMP.y += 0.08
  FACE_TMP.project(camera)
  onShot(canvas, { x: (FACE_TMP.x + 1) / 2, y: (1 - FACE_TMP.y) / 2 })
}

/** 推进立绘时钟（模块函数：lint 不让在组件里改传进来的 ref） */
function tick(clock: { current: number }, dt: number, still?: boolean) {
  const pin = (window as unknown as { __heroT?: number }).__heroT
  // 拍静态图：定在待机架势里的同一刻
  clock.current = pin ?? (still ? 1 : clock.current + Math.min(dt, 0.1))
}

/** 立绘自己的时钟（秒）；截图脚本可以用 window.__heroT 钉住 */
function Clock({ clock, still }: { clock: { current: number }; still?: boolean }) {
  useFrame((_, dt) => tick(clock, dt, still))
  return null
}
