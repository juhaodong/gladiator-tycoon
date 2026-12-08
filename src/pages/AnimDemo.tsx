// 工坊里的动画片段样片（#workshop?anim=1）：两名斗士用现成动画片段（anim/clips.ts）演一段
// 走近、出剑、格挡、还击、受击、倒地。不登录、不跑战斗引擎，只看动作本身过不过关。
//   逐帧截图：脚本设 window.__wsTime（秒）；&t0= 从第几秒开始循环看
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

import { insideArena } from '../domain/combat/shape'
import { type ClipPose, type Cue, emptyPose, loadClips, sampleCues } from '../scene/anim/clips'
import { Arena } from '../scene/arena/Arena'
import { TEAM_BLUE, TEAM_RED } from '../scene/arena/layout'
import { ImpactFrame, Onomatopoeia, SparksAt, type WordHandle } from '../scene/fx'
import { SceneCanvas } from '../scene/SceneCanvas'
import { type VrmGear } from '../scene/vrm/pose'
import { VrmFighter } from '../scene/vrm/VrmFighter'
import { useGraphicsStore } from '../store/graphics'

const LOOP = 11
/** 命中时全场顿一下（秒） */
const HITSTOP = 0.09

interface Hit {
  /** 动画时间（秒） */
  at: number
  word: string
  by: 'a' | 'b'
  /** 冲击帧（只给重击） */
  impact?: boolean
}

// 蓝方（左，剑盾）：走近 → 架势 → 出剑被挡 → 挨一剑 → 反手一剑砍倒对手
const CUES_A: Cue[] = [
  { at: 0, clip: 'Walk_Loop', loop: true },
  { at: 1.75, clip: 'Sword_Idle', loop: true, fade: 0.3 },
  { at: 2.6, clip: 'Sword_A', fade: 0.1, travel: 0.15 },
  { at: 3.75, clip: 'Sword_Idle', loop: true, fade: 0.3 },
  { at: 5.0, clip: 'Hit_Chest', fade: 0.05 },
  { at: 5.33, clip: 'Sword_Idle', loop: true, fade: 0.25 },
  { at: 6.4, clip: 'Sword_Attack', fade: 0.12 },
  { at: 7.93, clip: 'Sword_Idle', loop: true, fade: 0.3 },
  { at: 9.2, clip: 'Idle_Loop', loop: true, fade: 0.6 },
]
// 红方（右，剑盾）：举盾等着 → 格挡 → 还一剑 → 挨重击倒地
const CUES_B: Cue[] = [
  { at: 0, clip: 'Idle_Shield_Loop', loop: true },
  { at: 2.55, clip: 'Sword_Block', fade: 0.12 },
  { at: 3.78, clip: 'Sword_Idle', loop: true, fade: 0.25 },
  { at: 4.28, clip: 'Sword_Attack', fade: 0.12 },
  { at: 5.81, clip: 'Sword_Idle', loop: true, fade: 0.3 },
  { at: 7.12, clip: 'Death01', fade: 0.06, rate: 1.35 },
]
const HITS: Hit[] = [
  { at: 2.9, word: '锵', by: 'a' },
  { at: 5.0, word: '斩', by: 'b' },
  { at: 7.12, word: '轰', by: 'a', impact: true },
]

const q = new URLSearchParams(location.search)
const T0 = Number(q.get('t0') ?? 0)
const pinned = () => (window as { __wsTime?: number }).__wsTime
const showTime = () => (pinned() ?? performance.now() / 1000 + T0) % LOOP

/** 演出时间 → 动画时间：每次命中顿 HITSTOP 秒 */
function animTime(show: number) {
  let t = show
  for (const h of HITS) {
    if (t <= h.at) break
    t -= Math.min(t - h.at, HITSTOP)
  }
  return t
}

function Actor({
  cues,
  gear,
  url,
  team,
  side,
  walkFrom,
}: {
  cues: Cue[]
  gear: VrmGear
  url: string
  team: string
  side: 1 | -1
  walkFrom?: number
}) {
  const place = useRef<THREE.Group>(null)
  const pose = useMemo<ClipPose>(() => emptyPose(), [])
  const clip = useMemo(
    () => () => (sampleCues(pose, cues, animTime(showTime())) ? pose : null),
    [pose, cues],
  )
  useFrame(() => {
    const g = place.current
    if (!g) return
    const t = animTime(showTime())
    const stand = -side * 0.6
    // 走近：匀速走到位，最后 0.3 秒收步
    const k = walkFrom === undefined ? 1 : Math.min(1, t / 1.9)
    g.position.set(walkFrom === undefined ? stand : walkFrom + (stand - walkFrom) * k, 0, 0)
    g.rotation.y = (side * Math.PI) / 2
  })
  return (
    <VrmFighter
      instance={`anim-${side}`}
      gear={gear}
      url={url}
      team={team}
      halo
      clip={clip}
      placeRef={place}
    />
  )
}

function HitFx({ hit }: { hit: Hit }) {
  const word = useRef<WordHandle>({
    age: null,
    at: new THREE.Vector3(),
    from: new THREE.Vector3(),
  })
  useFrame(() => {
    const t = showTime()
    // 命中在演出时间里的时刻：前面每次命中都多顿了一下
    const age = t - (hit.at + HITS.indexOf(hit) * HITSTOP)
    const on = age >= 0 && age < 0.7
    word.current.age = on ? age : null
    const s = hit.by === 'a' ? 1 : -1
    word.current.at.set(s * 0.45, 1.25, 0.1)
    word.current.from.set(-s * 0.7, 1.2, 0)
  })
  const team = hit.by === 'a' ? TEAM_BLUE : TEAM_RED
  return (
    <>
      <SparksAt age={() => word.current.age} at={() => word.current.at.toArray()} />
      <Onomatopoeia handle={word} text={hit.word} team={team} />
      {hit.impact && <ImpactFrame age={() => word.current.age} />}
    </>
  )
}

export function AnimDemo() {
  const quality = useGraphicsStore((s) => s.quality)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    loadClips().then(() => setReady(true))
  }, [])
  if (!ready) return <div className="h-dvh bg-sand-950" />
  const base = import.meta.env.BASE_URL
  return (
    <div className="h-dvh w-screen bg-sand-950">
      <SceneCanvas
        quality={quality}
        anime
        shadowSpan={12}
        fogRange={[70, 240]}
        fov={32}
        camera={[0.5, 1.55, 4.3]}
        target={[0, 1.02, 0]}
        minDistance={2}
        maxDistance={40}
      >
        <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
          <circleGeometry args={[160, 48]} />
          <meshBasicMaterial color="#E2CB9E" />
        </mesh>
        <Arena inside={(x, y) => insideArena(x, y, 20, 14)} mood={0.6} />
        <Actor
          cues={CUES_A}
          gear="murmillo"
          url={`${base}models/HairSample_Male.vrm`}
          team={TEAM_BLUE}
          side={1}
          walkFrom={-3.2}
        />
        <Actor
          cues={CUES_B}
          gear="thraex"
          url={`${base}models/AvatarSample_E.vrm`}
          team={TEAM_RED}
          side={-1}
        />
        {HITS.map((h) => (
          <HitFx key={h.at} hit={h} />
        ))}
      </SceneCanvas>
    </div>
  )
}
