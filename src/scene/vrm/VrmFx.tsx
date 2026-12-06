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

const ONOMATOPOEIA: Record<VrmGear, string> = {
  murmillo: '锵',
  thraex: '锵',
  barbarian: '轰',
  hoplo: '锵',
  veles: '嗖',
  archer: '嗖',
  pugil: '咚',
}
const METAL: VrmGear[] = ['murmillo', 'thraex', 'barbarian', 'hoplo']

const INK = new THREE.Color('#1A1420')
const SMOOTH = 28
/** 最后一个采样之后多久收掉刀光（约 3~4 帧） */
const RIBBON_FADE = 0.06
const SPEED_N = 12
/** 飞行物：脱手到命中飞多远（米） */
const FLIGHT = 1.1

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
}: VrmFxProps) {
  const teamCol = useMemo(() => new THREE.Color(team), [team])
  const ribbon = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOOTH * 4 * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(SMOOTH * 4 * 4), 4))
    const idx: number[] = []
    for (let i = 0; i < SMOOTH - 1; i++)
      for (let j = 0; j < 3; j++) {
        const a = i * 4 + j
        idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4)
      }
    g.setIndex(idx)
    return g
  }, [])
  const speed = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPEED_N * 3 * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(SPEED_N * 3 * 4), 4))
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
    const ranged = spec.kind === 'throw' || spec.kind === 'shoot'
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
      const fly = !!(flying && L && flyAge !== null && flyAge < flyDur)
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
    rm.visible = alive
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
        const pts = slash
          ? [
              p.clone().addScaledVector(d, 0.04),
              p.clone().addScaledVector(d, -w * 0.22),
              p.clone().addScaledVector(d, -w * 0.62),
              p.clone().addScaledVector(d, -w),
            ]
          : [
              p.clone().addScaledVector(d, w / 2),
              p.clone().addScaledVector(d, w * 0.18),
              p.clone().addScaledVector(d, -w * 0.18),
              p.clone().addScaledVector(d, -w / 2),
            ]
        for (let j = 0; j < 4; j++) pos.setXYZ(i * 4 + j, pts[j].x, pts[j].y, pts[j].z)
        const a = fade * (u < 0.08 ? u / 0.08 : 1)
        col.setXYZW(i * 4, teamCol.r, teamCol.g, teamCol.b, a)
        col.setXYZW(i * 4 + 1, 1, 1, 1, a)
        col.setXYZW(i * 4 + 2, 1, 1, 1, a)
        col.setXYZW(i * 4 + 3, teamCol.r, teamCol.g, teamCol.b, a * 0.9)
      }
      pos.needsUpdate = true
      col.needsUpdate = true
    }

    // ── 速度线：出手到顿帧结束（飞行物：整个飞行过程），刃尖身后 12 道墨色尖刺 ──
    const fast =
      acting &&
      h.length >= 2 &&
      (ranged
        ? flyAge !== null && flyAge < flyDur
        : at! >= spec.strikeFrom && at! < spec.hitstopEnd)
    sm.visible = fast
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
        for (let i = 0; i < SPEED_N; i++) {
          const o = side
            .clone()
            .multiplyScalar((rand(i + 3) - 0.5) * H * spread)
            .addScaledVector(up, (rand(i + 17) - 0.5) * H * 0.2)
          const head = last.tip
            .clone()
            .add(o)
            .addScaledVector(dir, -0.08 - rand(i + 5) * 0.25)
          const tail = head.clone().addScaledVector(dir, -(0.6 + rand(i + 9) * 0.7) * H * 0.5)
          // 加粗：头宽 1.4%~2.8% 人高
          const w = H * (0.014 + rand(i + 21) * 0.014)
          const a = head.clone().addScaledVector(side, w)
          const b = head.clone().addScaledVector(side, -w)
          pos.setXYZ(i * 3, a.x, a.y, a.z)
          pos.setXYZ(i * 3 + 1, b.x, b.y, b.z)
          pos.setXYZ(i * 3 + 2, tail.x, tail.y, tail.z)
          col.setXYZW(i * 3, INK.r, INK.g, INK.b, 0.92)
          col.setXYZW(i * 3 + 1, INK.r, INK.g, INK.b, 0.92)
          col.setXYZW(i * 3 + 2, INK.r, INK.g, INK.b, 0.0)
        }
        pos.needsUpdate = true
        col.needsUpdate = true
      } else sm.visible = false
    }

    // ── 命中 ──
    const hitAge = acting && at! >= spec.hit ? tSec - spec.hit * spec.dur : null
    sparkAge.current = METAL.includes(gear) ? hitAge : null
    sparkAt.current = hitPos.current.toArray() as [number, number, number]
    word.current.age = hitAge
    word.current.at.copy(hitPos.current)
    vrm.humanoid.getNormalizedBoneNode('chest')?.getWorldPosition(word.current.from)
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
        renderOrder={6}
      />
      {flying && <primitive object={flying} visible={false} />}
      <SparksAt age={() => sparkAge.current} at={() => sparkAt.current} />
      <Onomatopoeia handle={word} text={ONOMATOPOEIA[gear]} team={team} />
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

/** 冲击帧持续多久：两帧（按 60fps 算；钉帧截图时按命中后的秒数判断） */
const IMPACT_FRAMES = 2

function VrmImpactFrame({ age }: { age: () => number | null }) {
  const get = useThree((s) => s.get)
  const ink = useMemo(
    () => new THREE.MeshBasicMaterial({ color: INK, fog: false, toneMapped: false }),
    [],
  )
  useEffect(() => () => ink.dispose(), [ink])
  const frames = useRef(0)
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
    }
    const a = age()
    // 命中后真正画出来的前两帧；钉帧截图（逐帧拍 GIF）时按「命中后 2/60 秒内」算
    if (a === null || a < 0) frames.current = 0
    else if (prev.current === null || prev.current < 0 || (prev.current ?? 0) > a)
      frames.current = 0
    prev.current = a
    // 逐帧拍 GIF 时脚本可以把窗口改成「两个 GIF 帧」（window.__wsImpact 秒）
    const win = (window as { __wsImpact?: number }).__wsImpact ?? IMPACT_FRAMES / 60 + 1e-3
    const on = a !== null && a >= 0 && (a < win || frames.current < IMPACT_FRAMES)
    if (a !== null && a >= 0) frames.current++
    if (!on) return
    // 除了斗士，场上别的都藏起来；斗士统一画成墨色
    const walk = (o: THREE.Object3D) => {
      if (o.userData.fighter) return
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
