// I1：二次元打击感接到 VRM 斗士上（E4 那一套）。
//
//   出手   —— 刀光：宽月牙，最宽处约人高 1/3，外缘阵营色、内芯白；直刺是一道窄的枪芒，拳是拳风；
//             速度线：刃尖身后 12 道墨色尖刺（头粗尾尖）
//   飞的   —— 箭 / 投枪脱手后自己飞，身后拖速度线，飞到命中点消失
//   命中   —— 冲击帧（两帧）：白底 + 集中线 + 所有斗士压成墨色剪影，然后恢复；推镜；
//             金属的有火花；拟声字（屏高 1/5，命中点外侧、躲开所有人的脸、0.08 秒弹到 120%）
//   收招   —— 刀光 3~4 帧内收掉
//
// 时间全部按招式进度 t × 招式时长算，不读墙钟：逐帧截图、慢放、回放都一样。

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { VRM } from '@pixiv/three-vrm'

import { CameraPush, Onomatopoeia, SparksAt, type WordHandle } from '../fx'
import type { VrmKit } from './kit'
import type { VrmAttack, VrmGear } from './pose'
import { IMPACT_GATE, IMPACT_ON, MISSILE_GATE } from '../stage'

/**
 * 命中的拟声字按招式分：劈砍「斩」（蛮族大剑「轰」）、直刺「刺」/「噗」、拳「砰」/「咚」、
 * 箭和投枪射中「噗」；飞出去的那一下另有一个「嗖」。「锵」只留给挡住（兵器相撞）。
 */
const HIT_WORD: Record<VrmGear, string> = {
  murmillo: '刺',
  thraex: '斩',
  barbarian: '轰',
  hoplo: '噗',
  veles: '噗',
  archer: '噗',
  pugil: '砰',
}
const METAL: VrmGear[] = ['murmillo', 'thraex', 'barbarian', 'hoplo']

const INK = new THREE.Color('#1A1420')
const SMOOTH = 28
/** 最后一个采样之后多久收掉刀光（约 3~4 帧） */
const RIBBON_FADE = 0.06
const SPEED_N = 12
/** 刀光每个截面的点数：外缘阵营色带 + 白芯带 + 内缘阵营色带，各两点 */
const RV = 6
/** 飞行物：脱手到命中飞多远（米） */
const FLIGHT = 1.2

/** 显隐（写成模块函数：React 的 lint 不让在组件里直接改 props / memo 出来的对象） */
function show(o: THREE.Object3D, v: boolean) {
  o.visible = v
}

function rand(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const COL_VERT = /* glsl */ `
attribute vec4 aCol;
varying vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const COL_FRAG = /* glsl */ `
varying vec4 vCol;
void main() {
  gl_FragColor = vCol;
  #include <colorspace_fragment>
}
`
function colMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: COL_VERT,
    fragmentShader: COL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}

interface Sample {
  t: number
  tip: THREE.Vector3
  /** 刃的方向（握把 → 刃尖） */
  dir: THREE.Vector3
}

export interface VrmFxProps {
  vrm: VRM
  kit: VrmKit
  gear: VrmGear
  spec: VrmAttack
  /** 当前招式进度 0..1；不在出招时 null */
  at: () => number | null
  team: string
  /** 把这个人摆到招式第 t 时刻（刀光轨迹、命中点、出手点都靠它重新量，逐帧截图也对） */
  poseAt: (t: number) => void
  /** 冲击帧和推镜（同屏好几个人时只让一个人管） */
  impact?: boolean
  push?: boolean
  /** 远程招式命中时镜头会切到目标 */
  cut?: boolean
  /** 这一下当远程演（近战斗士换上的投枪 / 弓） */
  asRanged?: () => boolean
  /** 这一下被挡住了（盾 / 兵器架开）：命中字换成「锵」，不闪白 */
  clash?: () => boolean
}

export function VrmAttackFx({
  vrm,
  kit,
  gear,
  spec,
  at: getT,
  poseAt,
  team,
  impact,
  push = impact,
  cut,
  asRanged,
  clash,
}: VrmFxProps) {
  const teamCol = useMemo(() => new THREE.Color(team), [team])
  const ribbon = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOOTH * RV * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(SMOOTH * RV * 4), 4))
    const idx: number[] = []
    // 每个截面 RV 个点，两两成带；相邻带在同一位置换色 = 硬边
    for (let i = 0; i < SMOOTH - 1; i++)
      for (let j = 0; j < RV - 1; j += 2) {
        const a = i * RV + j
        idx.push(a, a + 1, a + RV, a + 1, a + RV + 1, a + RV)
      }
    g.setIndex(idx)
    return g
  }, [])
  const speed = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPEED_N * 4 * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(SPEED_N * 4 * 4), 4))
    // 每根线是个菱形：尾尖 → 中间两侧 → 头尖
    const idx: number[] = []
    for (let i = 0; i < SPEED_N; i++)
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2)
    g.setIndex(idx)
    return g
  }, [])
  const ribbonMat = useMemo(() => colMaterial(), [])
  const speedMat = useMemo(() => colMaterial(), [])
  // 飞出去的那支：手里那支的克隆（共用几何和材质）
  const flying = useMemo(() => kit.missile?.clone(true) ?? null, [kit])
  useEffect(
    () => () => {
      ribbonMat.dispose()
      speedMat.dispose()
      ribbon.dispose()
      speed.dispose()
    },
    [ribbonMat, speedMat, ribbon, speed],
  )
  const hist = useRef<Sample[]>([])
  const hitPos = useRef(new THREE.Vector3())
  const launch = useRef<{ p: THREE.Vector3; q: THREE.Quaternion; d: THREE.Vector3 } | null>(null)
  const hitKnown = useRef(false)
  const ribbonRef = useRef<THREE.Mesh>(null)
  const speedRef = useRef<THREE.Mesh>(null)
  const sparkAge = useRef<number | null>(null)
  const sparkAt = useRef<[number, number, number]>([0, 0, 0])
  const word = useRef<WordHandle>({ age: null, at: new THREE.Vector3(), from: new THREE.Vector3() })
  const clashWord = useRef<WordHandle>({
    age: null,
    at: new THREE.Vector3(),
    from: new THREE.Vector3(),
  })
  const relWord = useRef<WordHandle>({
    age: null,
    at: new THREE.Vector3(),
    from: new THREE.Vector3(),
  })
  const H = useMemo(() => {
    const hips = vrm.humanoid.getNormalizedBoneNode('hips')!
    return Math.max(1.4, (hips.position.y || 0.9) * 1.95)
  }, [vrm])

  /** 招式第 tt 时刻的刃尖 / 握把 / 飞行物（把人摆到那一刻量一下；调用方负责摆回来） */
  const probe = (tt: number) => {
    poseAt(tt)
    const tip = kit.tip(new THREE.Vector3())
    const grip = kit.grip(new THREE.Vector3())
    const m = kit.missile
    const mq = m ? m.getWorldQuaternion(new THREE.Quaternion()) : null
    return { tip, grip, mp: m ? m.getWorldPosition(new THREE.Vector3()) : null, mq }
  }

  useFrame(({ camera }) => {
    const rm = ribbonRef.current
    const sm = speedRef.current
    if (!rm || !sm) return
    const at = getT()
    const acting = at !== null && at >= 0 && at <= 1
    const tSec = (at ?? 0) * spec.dur
    const ranged = spec.kind === 'throw' || spec.kind === 'shoot' || !!asRanged?.()
    const h: Sample[] = []
    hist.current = h
    let probed = false

    // 一招开头清掉上一招记下的命中点和出手点
    if (!acting || at! < spec.strikeFrom) {
      hitKnown.current = false
      launch.current = null
    }
    const rel = spec.release ?? 2
    const flyDur = (spec.hit - rel) * spec.dur
    const flyAge = acting && at! >= rel ? (at! - rel) * spec.dur : null
    if (kit.missile) show(kit.missile, !(acting && at! >= rel && at! < (spec.reload ?? 1)))

    if (ranged && kit.missile) {
      // 脱手那一刻的位置和朝向：把人摆到脱手前一瞬量出来（逐帧截图也一样）
      if (acting && at! >= rel && !launch.current) {
        const r = probe(rel - 0.005)
        probed = true
        const d = new THREE.Vector3(0, 1, 0).applyQuaternion(r.mq!)
        launch.current = { p: r.mp!, q: r.mq!, d }
        hitPos.current.copy(r.mp!).addScaledVector(d, FLIGHT + 0.4)
        hitKnown.current = true
      }
      const L = launch.current
      const fly = !!(!MISSILE_GATE.external && flying && L && flyAge !== null && flyAge < flyDur)
      if (flying) show(flying, fly)
      if (fly && flying && L) {
        flying.position.copy(L.p).addScaledVector(L.d, (FLIGHT * flyAge!) / flyDur)
        flying.quaternion.copy(L.q)
        // 速度线跟着飞行物拖：取最近几个时刻的位置
        for (let i = 4; i >= 0; i--) {
          const age = Math.max(0, flyAge! - i * 0.012)
          const tip = L.p.clone().addScaledVector(L.d, (FLIGHT * age) / flyDur + 0.4)
          h.push({ t: rel * spec.dur + age, tip, dir: L.d.clone() })
        }
      }
    } else if (acting && at! >= spec.strikeFrom) {
      // ── 近战：出手 → 当前（最多到带过头的终点），把刃尖轨迹重新量一遍 ──
      const t1 = Math.min(at!, spec.strikeTo)
      const N = 14
      for (let i = 0; i <= N; i++) {
        const tt = spec.strikeFrom + ((t1 - spec.strikeFrom) * i) / N
        const r = probe(tt)
        h.push({ t: tt * spec.dur, tip: r.tip, dir: r.tip.clone().sub(r.grip).normalize() })
      }
      probed = true
      if (at! >= spec.hit && !hitKnown.current) {
        const r = probe(spec.hit)
        hitPos.current.copy(r.tip).lerp(r.grip, spec.kind === 'slash' ? 0.4 : 0.1)
        hitKnown.current = true
      }
    }
    // 摆回当前这一刻
    if (probed) poseAt(at!)

    // ── 刀光 ──
    const frozen = acting && at! >= spec.hit && at! <= spec.hitstopEnd
    const lastT = h.length ? h[h.length - 1].t : 0
    // 出手过程中刀光一直在；带过头之后 RIBBON_FADE 秒收掉
    const since = frozen || at! < spec.strikeTo ? 0 : tSec - lastT
    const alive = !ranged && h.length >= 2 && since < RIBBON_FADE
    rm.visible = alive && !IMPACT_ON.value
    if (alive) {
      const fade = 1 - since / RIBBON_FADE
      const curve = new THREE.CatmullRomCurve3(h.map((e) => e.tip))
      const pos = rm.geometry.attributes.position as THREE.BufferAttribute
      const col = rm.geometry.attributes.aCol as THREE.BufferAttribute
      // 劈砍：宽月牙（人高 1/3，沿刃往回铺）；直刺：窄枪芒；拳：拳风
      const slash = spec.kind === 'slash'
      const W = slash ? H / 3 : spec.kind === 'thrust' ? H / 9 : H / 10
      const p = new THREE.Vector3()
      const d = new THREE.Vector3()
      const tan = new THREE.Vector3()
      for (let i = 0; i < SMOOTH; i++) {
        const u = i / (SMOOTH - 1)
        curve.getPoint(u, p)
        if (slash) {
          const f = u * (h.length - 1)
          const i0 = Math.floor(f)
          const i1 = Math.min(h.length - 1, i0 + 1)
          d.copy(h[i0].dir)
            .lerp(h[i1].dir, f - i0)
            .normalize()
        } else {
          // 直刺 / 拳：宽度方向 = 垂直于运动方向和视线
          curve.getTangent(u, tan)
          const view = camera.position.clone().sub(p).normalize()
          d.crossVectors(tan, view).normalize()
        }
        // 月牙：两头尖、偏新的一头最宽
        const w = W * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.9)
        // 截面上的位置（沿 d，从外缘到内缘）：劈砍外缘贴着刃尖往回铺，直刺 / 拳左右对称
        const off = slash
          ? [0.04, -w * 0.3, -w * 0.3, -w * 0.78, -w * 0.78, -w]
          : [w / 2, w * 0.22, w * 0.22, -w * 0.22, -w * 0.22, -w / 2]
        // 外缘实心阵营色、内芯纯白、内缘阵营色；不透明 0.95，只在收掉时整体淡出
        const a = 0.95 * fade
        for (let j = 0; j < RV; j++) {
          const q = p.clone().addScaledVector(d, off[j])
          pos.setXYZ(i * RV + j, q.x, q.y, q.z)
          const white = j === 2 || j === 3
          if (white) col.setXYZW(i * RV + j, 1, 1, 1, a)
          else col.setXYZW(i * RV + j, teamCol.r, teamCol.g, teamCol.b, a)
        }
      }
      pos.needsUpdate = true
      col.needsUpdate = true
    }

    // ── 速度线：出手到顿帧结束（飞行物：整个飞行过程），12 道浅色细线铺在人物后面 ──
    const fast =
      acting &&
      h.length >= 2 &&
      (ranged
        ? flyAge !== null && flyAge < flyDur
        : at! >= spec.strikeFrom && at! < spec.hitstopEnd)
    sm.visible = fast && !IMPACT_ON.value
    if (fast) {
      const last = h[h.length - 1]
      const prev = h[Math.max(0, h.length - 4)]
      const dir = last.tip.clone().sub(prev.tip)
      const len = dir.length()
      if (len > 1e-4) {
        dir.divideScalar(len)
        const view = camera.position.clone().sub(last.tip).normalize()
        const side = dir.clone().cross(view).normalize()
        const up = dir.clone().cross(side).normalize()
        const pos = sm.geometry.attributes.position as THREE.BufferAttribute
        const col = sm.geometry.attributes.aCol as THREE.BufferAttribute
        const spread = ranged ? 0.3 : 0.55
        // 铺在人物后面：整组往离镜头远的方向推半米（有深度测试，人会挡住它）
        const back = view.clone().multiplyScalar(-0.5)
        for (let i = 0; i < SPEED_N; i++) {
          const o = side
            .clone()
            .multiplyScalar((rand(i + 3) - 0.5) * H * spread)
            .addScaledVector(up, (rand(i + 17) - 0.5) * H * 0.2)
            .add(back)
          const head = last.tip
            .clone()
            .add(o)
            .addScaledVector(dir, -0.08 - rand(i + 5) * 0.25)
          const len = (0.6 + rand(i + 9) * 0.7) * H * 0.5
          const tail = head.clone().addScaledVector(dir, -len)
          const mid = head.clone().addScaledVector(dir, -len * 0.4)
          // 两头尖、中间粗（0.5%~0.9% 人高），浅色半透明
          const w = H * (0.005 + rand(i + 21) * 0.004)
          const l = mid.clone().addScaledVector(side, w)
          const r = mid.clone().addScaledVector(side, -w)
          for (const [k, v] of [tail, l, r, head].entries()) pos.setXYZ(i * 4 + k, v.x, v.y, v.z)
          col.setXYZW(i * 4, 1, 1, 1, 0)
          col.setXYZW(i * 4 + 1, 1, 0.98, 0.92, 0.6)
          col.setXYZW(i * 4 + 2, 1, 0.98, 0.92, 0.6)
          col.setXYZW(i * 4 + 3, 1, 1, 1, 0.15)
        }
        pos.needsUpdate = true
        col.needsUpdate = true
      } else sm.visible = false
    }

    // ── 命中 ──
    // 战斗里远程的东西由战斗页飞过去：这边不在出手的人跟前放命中的字和闪光
    const hitAge =
      acting && at! >= spec.hit && !(ranged && MISSILE_GATE.external)
        ? tSec - spec.hit * spec.dur
        : null
    sparkAge.current = METAL.includes(gear) ? hitAge : null
    sparkAt.current = hitPos.current.toArray() as [number, number, number]
    // 镜头切回出手的人之后（命中 0.25 秒后），目标那边的字就不留了（不然会挂在出手的人脸上）
    word.current.age = cut && ranged && hitAge !== null && hitAge > 0.25 ? null : hitAge
    word.current.at.copy(hitPos.current)
    // 被挡住：字换成「锵」（挡格的火花由战斗页在守方身前放）
    const blocked = !!clash?.()
    clashWord.current.age = blocked ? word.current.age : null
    clashWord.current.at.copy(hitPos.current)
    if (blocked) word.current.age = null
    // 飞出去的那一下：「嗖」放在出手点
    const relAge = ranged && launch.current && flyAge !== null ? flyAge : null
    relWord.current.age = relAge !== null && relAge < flyDur ? relAge : null
    if (launch.current) relWord.current.at.copy(launch.current.p)
    vrm.humanoid.getNormalizedBoneNode('chest')?.getWorldPosition(relWord.current.from)
    vrm.humanoid.getNormalizedBoneNode('chest')?.getWorldPosition(word.current.from)
    clashWord.current.from.copy(word.current.from)
  })

  return (
    <>
      <mesh
        ref={ribbonRef}
        geometry={ribbon}
        material={ribbonMat}
        frustumCulled={false}
        renderOrder={6}
      />
      <mesh
        ref={speedRef}
        geometry={speed}
        material={speedMat}
        frustumCulled={false}
        renderOrder={3}
      />
      {flying && <primitive object={flying} visible={false} />}
      <SparksAt age={() => sparkAge.current} at={() => sparkAt.current} />
      <HitFlash age={() => word.current.age} at={() => hitPos.current} team={team} />
      <Onomatopoeia handle={word} text={HIT_WORD[gear]} team={team} />
      <Onomatopoeia handle={clashWord} text="锵" team={team} />
      {(spec.kind === 'throw' || spec.kind === 'shoot') && (
        <Onomatopoeia handle={relWord} text="嗖" team={team} />
      )}
      {impact && <VrmImpactFrame age={() => word.current.age} />}
      {push && <CameraPush age={() => word.current.age} />}
    </>
  )
}

// ── 冲击帧：两帧。白底 + 集中线（画在背景上）+ 所有斗士压成墨色剪影，然后恢复 ──

let impactBg: THREE.CanvasTexture | null = null
/** 白底 + 从四周往中心戳的墨色细刺，中间留一个椭圆空白 */
function impactBackground(): THREE.CanvasTexture {
  if (impactBg) return impactBg
  const S = 1024
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#FFFFFF'
  g.fillRect(0, 0, S, S)
  g.fillStyle = '#1A1420'
  const N = 150
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2 + rand(i + 400) * 0.03
    const r0 = S * (0.3 + rand(i + 500) * 0.16)
    const r1 = S * 0.75
    const w = (0.004 + rand(i + 600) * 0.014) * Math.PI
    g.beginPath()
    g.moveTo(S / 2 + Math.cos(th) * r0, S / 2 + Math.sin(th) * r0)
    g.lineTo(S / 2 + Math.cos(th - w) * r1, S / 2 + Math.sin(th - w) * r1)
    g.lineTo(S / 2 + Math.cos(th + w) * r1, S / 2 + Math.sin(th + w) * r1)
    g.closePath()
    g.fill()
  }
  impactBg = new THREE.CanvasTexture(c)
  impactBg.colorSpace = THREE.SRGBColorSpace
  return impactBg
}

/** 冲击帧持续多久（墙上时钟，秒）：60fps 下约两帧 */
const IMPACT_SECONDS = 0.1

function VrmImpactFrame({ age }: { age: () => number | null }) {
  const get = useThree((s) => s.get)
  const ink = useMemo(
    () => new THREE.MeshBasicMaterial({ color: INK, fog: false, toneMapped: false }),
    [],
  )
  useEffect(() => () => ink.dispose(), [ink])
  const mine = useRef(false)
  useEffect(
    () => () => {
      if (mine.current) impactHtml(-1)
    },
    [],
  )
  const start = useRef<number | null>(null)
  const prev = useRef<number | null>(null)
  const hidden = useRef<THREE.Object3D[]>([])
  const saved = useRef<{ bg: THREE.Scene['background']; fog: THREE.Scene['fog'] } | null>(null)
  useFrame(() => {
    const { scene } = get()
    if (saved.current) {
      for (const o of hidden.current) o.visible = true
      hidden.current = []
      scene.background = saved.current.bg
      scene.fog = saved.current.fog
      scene.overrideMaterial = null
      saved.current = null
      IMPACT_ON.value = false
    }

    const a = age()
    // 命中那一刻起按时钟亮 IMPACT_SECONDS（两帧合计约 0.1 秒）；不按渲染帧数算，慢设备不会被拖长。
    // 慢动作（击杀）里动作时间变慢，所以用墙上时钟，不用动作的 age。
    const now = (window as { __wsTime?: number }).__wsTime ?? performance.now() / 1000
    if (a === null || a < 0) start.current = null
    else if (prev.current === null || prev.current < 0 || prev.current > a)
      start.current = IMPACT_GATE.allow() ? now : null
    prev.current = a
    // 逐帧拍 GIF 时脚本可以改窗口长度（window.__wsImpact 秒）
    const win = (window as { __wsImpact?: number }).__wsImpact ?? IMPACT_SECONDS
    const on = start.current !== null && now - start.current < win
    if (on !== mine.current) {
      mine.current = on
      impactHtml(on ? 1 : -1)
    }
    if (!on) return
    IMPACT_ON.value = true
    // 除了斗士，场上别的都藏起来；斗士统一画成墨色
    const keep = IMPACT_GATE.keep
    const walk = (o: THREE.Object3D) => {
      if (o.userData.fighter) {
        // 不在交手的人连人带装备整个不画
        if (keep && !keep(o.userData.fighterId) && o.visible) {
          o.visible = false
          hidden.current.push(o)
        }
        return
      }
      const m = o as THREE.Mesh
      if (m.isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine) {
        if (o.visible) {
          o.visible = false
          hidden.current.push(o)
        }
      }
      for (const c of o.children) walk(c)
    }
    walk(scene)
    saved.current = { bg: scene.background, fog: scene.fog }
    scene.background = impactBackground()
    scene.fog = null
    scene.overrideMaterial = ink
  })
  return null
}

/**
 * 叠在画面上的 DOM（名牌、字幕、纪事）也跟着冲击帧藏起来（index.css 的 .impact-frame）。
 * 场上每人一个冲击帧组件，按计数开关，免得一个人关掉了另一个人正亮着的。
 */
let impactCount = 0
function impactHtml(d: number) {
  impactCount = Math.max(0, impactCount + d)
  document.documentElement.classList.toggle('impact-frame', impactCount > 0)
}

// ── 受击火花：命中点一个白色星形爆闪 + 5 片阵营色碎片往外飞，约 3 帧，不见血 ──

let starTex: THREE.CanvasTexture | null = null
/** 八角星：长短尖交替，白芯，外圈一道墨色细边 */
function starTexture(): THREE.CanvasTexture {
  if (starTex) return starTex
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.translate(S / 2, S / 2)
  const path = () => {
    g.beginPath()
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? S * 0.11 : i % 4 ? S * 0.3 : S * 0.47
      const th = (i / 16) * Math.PI * 2 - Math.PI / 2
      g.lineTo(Math.cos(th) * r, Math.sin(th) * r)
    }
    g.closePath()
  }
  path()
  g.lineJoin = 'round'
  g.lineWidth = S * 0.035
  g.strokeStyle = '#1A1420'
  g.stroke()
  g.fillStyle = '#FFFFFF'
  g.fill()
  starTex = new THREE.CanvasTexture(c)
  starTex.colorSpace = THREE.SRGBColorSpace
  return starTex
}
let shardTex: THREE.CanvasTexture | null = null
/** 碎片：细长菱形，白色（材质色染成阵营色），墨边 */
function shardTexture(): THREE.CanvasTexture {
  if (shardTex) return shardTex
  const S = 64
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.beginPath()
  g.moveTo(S / 2, 2)
  g.lineTo(S * 0.68, S / 2)
  g.lineTo(S / 2, S - 2)
  g.lineTo(S * 0.32, S / 2)
  g.closePath()
  g.fillStyle = '#FFFFFF'
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = '#1A1420'
  g.stroke()
  shardTex = new THREE.CanvasTexture(c)
  shardTex.colorSpace = THREE.SRGBColorSpace
  return shardTex
}

interface FlashParts {
  star: THREE.Sprite
  shards: THREE.Sprite[]
}

/** 摆一帧受击火花（模块函数：组件里不能直接改 memo 出来的对象） */
function drawFlash(parts: FlashParts, a: number, p: THREE.Vector3, camera: THREE.Camera) {
  // 星：一下弹到最大再收，同时转一点
  const k = a / FLASH_LIFE
  parts.star.visible = k < 1
  parts.star.position.copy(p)
  const sc = 0.85 * (k < 0.35 ? 0.5 + (k / 0.35) * 0.7 : 1.2 - (k - 0.35) * 0.9)
  parts.star.scale.set(sc, sc, 1)
  parts.star.material.rotation = 0.3 + k * 0.4
  // 碎片：在屏幕平面里往外飞（按镜头的右 / 上方向撒开），一边飞一边缩
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
  const f = a / SHARD_LIFE
  parts.shards.forEach((sp, i) => {
    const th = (i / SHARD_N) * Math.PI * 2 + rand(i + 70) * 0.8
    const dist = (0.12 + 0.55 * Math.sqrt(f)) * (0.8 + rand(i + 80) * 0.4)
    sp.position
      .copy(p)
      .addScaledVector(right, Math.cos(th) * dist)
      .addScaledVector(up, Math.sin(th) * dist)
    const s2 = 0.2 * (1 - f * 0.5)
    sp.scale.set(s2 * 0.6, s2, 1)
    // 菱形长轴顺着飞的方向
    sp.material.rotation = th - Math.PI / 2
  })
}

const FLASH_LIFE = 0.055
const SHARD_LIFE = 0.1
const SHARD_N = 5

function HitFlash({
  age,
  at,
  team,
}: {
  age: () => number | null
  at: () => THREE.Vector3
  team: string
}) {
  const group = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const star = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starTexture(),
        depthTest: false,
        toneMapped: false,
        fog: false,
      }),
    )
    star.renderOrder = 8
    const shards = Array.from({ length: SHARD_N }, () => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: shardTexture(),
          color: team,
          depthTest: false,
          toneMapped: false,
          fog: false,
        }),
      )
      sp.renderOrder = 8
      return sp
    })
    return { star, shards }
  }, [team])
  useEffect(
    () => () => {
      parts.star.material.dispose()
      for (const s of parts.shards) s.material.dispose()
    },
    [parts],
  )
  useFrame(({ camera }) => {
    const g = group.current
    if (!g) return
    const a = age()
    const on = a !== null && a >= 0 && a < SHARD_LIFE && !IMPACT_ON.value
    g.visible = on
    if (!on) return
    drawFlash(parts, a!, at(), camera)
  })
  return (
    <group ref={group} visible={false}>
      <primitive object={parts.star} />
      {parts.shards.map((sp, i) => (
        <primitive key={i} object={sp} />
      ))}
    </group>
  )
}
