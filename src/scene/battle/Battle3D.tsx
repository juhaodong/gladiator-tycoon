// 第 3 阶段：3D 战场（K0 起按「一次只演一件事」重排）。
//
// 事件不再按固定节拍一条条冒出来，而是先排进时间表（timeline.ts）：
//   轮到谁 → 他的光圈亮起、一张一缩，其余的人压暗，镜头转过去
//   → 走：先转身，再沿路径一格一格走（每秒约 3 格，斜走也沿格子）
//   → 打：镜头推近两人，出手前 0.3 秒地上拉一条阵营色指示线，蓄力 / 出手 / 命中（对手后仰、滑退半步）
//   → 收招停一下 → 下一个人
// 战报、血条跟着时间表揭晓（onIndex 告诉上层播到第几条）；倍速只压缩间隔，不压缩动作。
//
// 镜头：俯角从 40° 起试，镜头要在沙地开口正上方、高过墙头；竖屏还要求下半屏是沙地（留给战报），
// 试不出来才抬高俯角。每个动作都框住这件事有关的人：走路框住起点、终点和要打的人，出招框住攻防两人，
// 远程招式先框住出手的人、命中时切到目标。
//
// 不碰 store / services；战斗规则、格子都在上层。

import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import type { BattleEvent } from '../../models/Battle'
import type { Quality } from '../../store/graphics'
import { BOW_SHOT, DODGE, LEAP, loadAllClips, SPEAR_THRUST } from '../anim/authored'
import { type ClipPose, clipsReady, emptyPose, sampleClip } from '../anim/clips'
import { ClipDriver, type Want } from '../anim/driver'
import { Arena } from '../arena/Arena'
import { SparksAt } from '../fx'
import { corners, type FitWindow, solve } from '../arena/fit'
import { clearShot, onSand, TEAM_BLUE, TEAM_RED } from '../arena/layout'
import { gearOf } from '../fighter/kit'
import { SceneCanvas } from '../SceneCanvas'
import { IMPACT_GATE, IMPACT_ON, MISSILE_GATE } from '../stage'
import { VRM_ATTACK, type VrmGear } from '../vrm/pose'
import { VrmFighter } from '../vrm/VrmFighter'
import { Terrain3D } from './Terrain3D'
import { elevationAt } from './terrainHeight'
import {
  advance,
  attackAt,
  emptyTimeline,
  extendTimeline,
  hpAt,
  downAt,
  skillAt,
  SKILL_SHOW,
  staminaAt,
  HEAVY_SKILLS,
  moveAt,
  PACE,
  placeAt,
  revealedAt,
  type Timeline,
  type TLAttack,
  timeOfIndex,
  turnAt,
} from './timeline'

export interface Battle3DFighter {
  id: string
  side: 'blue' | 'red'
  weapon: WeaponType
  /** 头顶名牌（只在轮到他、或他是被打的那个时显示） */
  name?: string
  maxHp?: number
}

interface Props {
  fighters: readonly Battle3DFighter[]
  /** 目前已知的全部事件（直播时还在往后长） */
  events: readonly BattleEvent[]
  /** 上层的播放进度（第几条已揭晓）：跳到结尾、重看时用它把画面拨过去 */
  index: number
  /** 画面演到哪，就把揭晓到第几条报上去 */
  onIndex: (n: number) => void
  playing: boolean
  /** 倍速：只压缩间隔 */
  speed: number
  width: number
  height: number
  /** 看台情绪 0-100 */
  mood: number
  quality: Quality
  /** 格子在不在可站区域（domain/combat/shape.ts 的 insideArena，上层传进来） */
  inside: (x: number, y: number) => boolean
  /** 竖屏：下半屏留给战报 */
  portrait: boolean
  /** 接管时钟（秒）：截图脚本逐帧拍 GIF 用；不给就用渲染时钟 */
  clock?: () => number
  /** 动作混合、呼吸、步伐（默认开；对比旧版时关） */
  fluid?: boolean
  /** 用现成动画片段演（默认开；关掉 = 旧的手摆姿势，对比用） */
  clips?: boolean
  /** 画面右边被盖住的比例（手机横屏的战报侧栏）：取景让开这一块 */
  reserveRight?: number
  /** 画面下边被盖住的比例（手机收起时的两行字幕） */
  reserveBottom?: number
  /** 招式名怎么显示（上层按界面语言翻译）；不给就用数据里的中文名 */
  skillLabel?: (name: string) => string
}

/** 男底模穿这四个流派，其余女底模（和 H2 验收过的七流派阵容一致） */
const MALE: VrmGear[] = ['murmillo', 'barbarian', 'hoplo', 'pugil']
const vrmUrl = (gear: VrmGear) =>
  `${import.meta.env.BASE_URL}models/${MALE.includes(gear) ? 'HairSample_Male' : 'AvatarSample_E'}.vrm`

const LONG_AGO = -1e5

/** 每人这一帧的演出状态（从时间表采样，只有朝向是平滑出来的） */
interface Anim {
  x: number
  z: number
  /** 脚下的高度（站在高台上） */
  y: number
  face: number
  attackAt: number
  hurtAt: number
  /** 闪开对方这一下的时刻（本该命中的那一刻；没有 = LONG_AGO） */
  dodgeAt: number
  /** 最近一次挡格（命中时刻）和挡法 */
  guardAt: number
  guardKind: 'parry' | 'shield'
  /** 跃进（跳跃攻击）腾空的进度 0..1；不在空中 = -1 */
  leap: number
  /** 被打翻在地：倒下的时刻（没倒 = undefined） */
  stunAt?: number
  /** 这一招带出的特殊招式 */
  attackSkill?: string
  /** 这一下用的是中途换上的投枪 / 弓：按投掷演，不出刀光 */
  attackProxy?: boolean
  /** 这一招被挡住了（盾 / 兵器架开） */
  attackBlocked?: boolean
  /** 体力 0..1 */
  st: number
  dieAt: number
  speed: number
  phase: number
  glow: number
  dim: number
  hp?: number
  /** 头顶名牌的显示程度 0..1 */
  tag: number
  /** 特写里挡住交手两人、换不开机位的旁人（整个不画） */
  front: boolean
  /** 交锋画面里的局外人：整个人藏起来 */
  hidden: boolean
  /** 名牌往上错开（和行动者挨得太近） */
  tagUp: boolean
}

interface Stage {
  tl: Timeline
  /** 节目时间（秒） */
  T: number
  /** 上一帧的真实时钟 */
  wall: number | null
  dt: number
  anims: Map<string, Anim>
  /** 最近报上去的进度：上层回传的 index 如果是其中之一就不算「跳转」 */
  reported: number[]
  lastProp: number
  clock?: () => number
  /** 格子坐标 → 世界 (x, z) */
  toWorld: (x: number, y: number) => [number, number]
  /** 每个人胸口的骨头（插在身上的箭 / 投枪跟着它） */
  chests: Map<string, { current: THREE.Object3D | null }>
  /** 交锋画面里的两个人（屏幕上左边的、右边的）；地图视角时为空 */
  duel: [string, string] | null
  /** 各座高台中心的世界坐标（站上去的人要抬高） */
  platforms: [number, number][]
  /** 立柱的位置：镜头别让它挡住交手的人 */
  pillars: THREE.Vector3[]
  /** 交锋画面里挡在两人前面的立柱先不画（下标同 pillars） */
  pillarOff: boolean[]
}

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

// ── 播放 ─────────────────────────────────────────────────────────────

function play(
  st: Stage,
  wallNow: number,
  index: number,
  playing: boolean,
  speed: number,
  onIndex: (n: number) => void,
) {
  // 接管时钟（截图）时允许一帧跳很远：时间表本身可以随便采样
  const cap = st.clock ? 1e4 : 0.1
  const dt = st.wall === null ? 0 : Math.max(0, Math.min(cap, wallNow - st.wall))
  st.wall = wallNow
  st.dt = dt
  // 上层自己拨了进度（跳到结尾 / 重看）：画面跟过去
  if (index !== st.lastProp) {
    st.lastProp = index
    if (!st.reported.includes(index)) {
      st.T = timeOfIndex(st.tl, index)
      st.reported = [index]
    }
  }
  if (playing) st.T = advance(st.tl, st.T, dt, Math.max(0.1, speed), st.tl.end)
  const n = Math.max(revealedAt(st.tl, st.T), st.reported[st.reported.length - 1] ?? 0)
  if (n !== st.reported[st.reported.length - 1]) {
    st.reported = [...st.reported.slice(-7), n]
    onIndex(n)
  }
}

/** 受击滑退：0.12 秒滑出 0.3 米，再 0.5 秒滑回（倒下的不回） */
function knock(t: number, dead: boolean) {
  if (t < 0 || t > 0.62) return dead && t > 0 ? 0.3 : 0
  if (t < 0.12) return 0.3 * Math.sin((t / 0.12) * (Math.PI / 2))
  return dead ? 0.3 : 0.3 * (1 - ease((t - 0.12) / 0.5))
}

function sample(
  st: Stage,
  fighters: readonly Battle3DFighter[],
  toWorld: (x: number, y: number) => [number, number],
) {
  const { tl, T, dt } = st
  const turn = turnAt(tl, T)
  const att = attackAt(tl, T)
  const actor = att?.id ?? turn?.actor
  const target = att?.target
  for (const f of fighters) {
    let a = st.anims.get(f.id)
    const p = placeAt(tl, f.id, T)
    let [x, z] = toWorld(p.x, p.y)
    if (!a) {
      a = {
        x,
        z,
        y: 0,
        face: f.side === 'blue' ? Math.PI / 2 : -Math.PI / 2,
        attackAt: LONG_AGO,
        hurtAt: LONG_AGO,
        dodgeAt: LONG_AGO,
        guardAt: LONG_AGO,
        guardKind: 'parry',
        leap: -1,
        st: 1,
        dieAt: LONG_AGO,
        speed: 0,
        phase: 0,
        glow: 0,
        dim: 0,
        tag: 0,
        front: false,
        hidden: false,
        tagUp: false,
      }
      st.anims.set(f.id, a)
    }
    const dieAt = tl.deaths.get(f.id)
    a.dieAt = dieAt !== undefined && dieAt <= T ? dieAt : LONG_AGO
    // 出招：最近一招（还没开始的不算——时间为负，VrmFighter 自己会跳过）
    a.attackAt = LONG_AGO
    let myAttack: (typeof tl.attacks)[number] | undefined
    for (let i = tl.attacks.length - 1; i >= 0; i--) {
      const k = tl.attacks[i]
      if (k.id === f.id && k.push <= T) {
        a.attackAt = k.t0
        myAttack = k
        a.attackSkill = k.skill
        a.attackProxy = !!k.proxy
        a.attackBlocked = k.result === 'block'
        break
      }
    }
    // 受击：后仰 + 滑退半步（挡住的只后仰一点，不滑）
    a.hurtAt = LONG_AGO
    let by: string | undefined
    for (const h of tl.hurts.get(f.id) ?? []) {
      if (h.t > T) break
      a.hurtAt = h.t
      by = h.block ? undefined : h.by
    }
    if (by) {
      const src = st.anims.get(by)
      if (src) {
        const d = Math.hypot(x - src.x, z - src.z) || 1
        const k = knock(T - a.hurtAt, a.dieAt > 0)
        x += ((x - src.x) / d) * k
        z += ((z - src.z) / d) * k
      }
    }
    // 闪避：对方出手到位的那一刻，人已经往侧后方滑开半步，随后回到原位
    // 挡格：命中前一点点就把兵器 / 盾抬到位（GUARD_CLIP.lead），命中那一刻正好架住
    a.guardAt = LONG_AGO
    for (const g of tl.guards.get(f.id) ?? []) {
      if (g.t - GUARD_CLIP[g.kind].lead > T) break
      a.guardAt = g.t
      a.guardKind = g.kind
    }
    a.dodgeAt = LONG_AGO
    for (const dg of tl.dodges.get(f.id) ?? []) {
      if (dg.t - DODGE.peak > T) break
      a.dodgeAt = dg.t
      const src = st.anims.get(dg.by)
      const dt2 = T - (dg.t - DODGE.peak)
      if (src && dt2 < DODGE.dur) {
        const d = Math.hypot(x - src.x, z - src.z) || 1
        const ux = (x - src.x) / d
        const uz = (z - src.z) / d
        const k = Math.min(
          ease(dt2 / DODGE.peak),
          1 - ease((dt2 - DODGE.peak - DODGE.hold) / (DODGE.dur - DODGE.peak - DODGE.hold)),
        )
        // 往后 DODGE_SLIDE.back、往自己左手边 DODGE_SLIDE.side（和片段里上身歪的方向一致）
        x += (ux * DODGE_SLIDE.back - uz * DODGE_SLIDE.side) * k
        z += (uz * DODGE_SLIDE.back + ux * DODGE_SLIDE.side) * k
      }
    }
    // 交锋画面：近战两人隔一格只有 1 米，会叠在一起——演的时候各退一点，演完回原位
    if (att && !att.ranged && (f.id === att.id || f.id === att.target)) {
      const o = placeAt(tl, f.id === att.id ? att.target : att.id, T)
      const [ox, oz] = toWorld(o.x, o.y)
      const [bx, bz] = toWorld(p.x, p.y)
      const d = Math.hypot(bx - ox, bz - oz) || 1
      const gap = skillClip(att.skill, att.gear)?.gap ?? DUEL_GAP[att.gear] ?? DUEL_GAP.default
      const w = Math.min(ease((T - att.push) / 0.2), ease((att.end + PACE.recover - T) / 0.2))
      if (d < gap) {
        x += ((bx - ox) / d) * ((gap - d) / 2) * w
        z += ((bz - oz) / d) * ((gap - d) / 2) * w
      } else if (d > gap && f.id === att.id) {
        // 隔着两三格出手的长兵器（长枪 1~3 格、双手剑 2 格）：出手的人自己踏上去，
        // 到兵器够得着的距离再打，打完退回原来那一格
        x -= ((bx - ox) / d) * (d - gap) * w
        z -= ((bz - oz) / d) * (d - gap) * w
      }
    }
    a.x = x
    a.z = z
    a.y = elevationAt(st.platforms, x, z)
    // 步伐：走路时速度 1（起步 / 落脚各 0.12 秒渐变），相位按走过的距离
    const mv = moveAt(tl, f.id, T)
    const sp =
      mv && T >= mv.walk ? Math.min(ease((T - mv.walk) / 0.12), ease((mv.t1 - T) / 0.12)) : 0
    a.speed = sp
    // 跳跃攻击：走位的最后一段腾空跃过去
    a.leap = -1
    if (mv?.leap !== undefined && T >= mv.leap) {
      a.leap = (T - mv.leap) / (mv.t1 - mv.leap || 1)
      a.y += LEAP_HEIGHT * 4 * a.leap * (1 - a.leap)
    }
    a.phase = (p.walked / 1.15) * Math.PI * 2
    // 朝向
    let want: number | undefined
    if (p.dir && (p.dir[0] || p.dir[1])) want = Math.atan2(p.dir[0], p.dir[1])
    else if (myAttack && T <= myAttack.end + 0.3) {
      const b = st.anims.get(myAttack.target)
      if (b) want = Math.atan2(b.x - a.x, b.z - a.z)
    } else if (by && T - a.hurtAt < 1) {
      const b = st.anims.get(by)
      if (b) want = Math.atan2(b.x - a.x, b.z - a.z)
    } else {
      let best = Infinity
      for (const o of fighters) {
        if (o.side === f.side || (tl.deaths.get(o.id) ?? Infinity) <= T) continue
        const b = st.anims.get(o.id)
        if (!b) continue
        const d = Math.hypot(b.x - a.x, b.z - a.z)
        if (d < best) {
          best = d
          want = Math.atan2(b.x - a.x, b.z - a.z)
        }
      }
    }
    if (want !== undefined && a.dieAt < 0) {
      const d = Math.atan2(Math.sin(want - a.face), Math.cos(want - a.face))
      // 起步前那 0.15 秒要转到位
      a.face += d * Math.min(1, dt * (mv ? 18 : 9))
    }
    // 焦点：轮到的人亮、其余压暗 20%；没有人在行动（开场）时都不压
    const on = f.id === actor
    const hit = f.id === target
    const gw = on ? 1 : 0
    const dm = actor && !on && !hit ? (a.front ? 0.6 : 0.2) : 0
    const k = Math.min(1, dt * 8)
    a.glow += (gw - a.glow) * k
    a.dim += (dm - a.dim) * k
    a.tag = (on || hit) && a.dieAt < 0 ? 1 : 0
    const me = actor ? st.anims.get(actor) : undefined
    a.tagUp = hit && !!me && Math.hypot(me.x - a.x, me.z - a.z) < 2.2
    a.hp = hpAt(tl, f.id, T)
    a.st = staminaAt(tl, f.id, T)
    a.stunAt = downAt(tl, f.id, T)
  }
}

function Player({
  stage,
  fighters,
  events,
  index,
  onIndex,
  playing,
  speed,
  gearOfId,
  toWorld,
  inside,
}: {
  stage: Stage
  inside: (x: number, y: number) => boolean
  fighters: readonly Battle3DFighter[]
  events: readonly BattleEvent[]
  index: number
  onIndex: (n: number) => void
  playing: boolean
  speed: number
  gearOfId: Map<string, VrmGear>
  toWorld: (x: number, y: number) => [number, number]
}) {
  useFrame(({ clock }) => {
    if (events.length < stage.tl.count) resetStage(stage)
    extendTimeline(
      stage.tl,
      events,
      (id) => gearOfId.get(id) ?? 'pugil',
      inside,
      (id) => fighters.find((f) => f.id === id)?.maxHp,
    )
    if (stage.clock) {
      const w = window as { __tl?: Timeline; __seekT?: (t: number) => void }
      w.__tl = stage.tl
      // 截图脚本：直接把演出时间拨到 t（看某一招的某一刻）
      DEBUG_CLIP.over = (w as { __forceClip?: typeof DEBUG_CLIP.over }).__forceClip
      w.__seekT = (t) => {
        stage.T = t
      }
    }
    play(stage, stage.clock ? stage.clock() : clock.elapsedTime, index, playing, speed, onIndex)
    sample(stage, fighters, toWorld)
  })
  return null
}
function resetStage(st: Stage) {
  st.tl = emptyTimeline()
  st.T = 0
  st.reported = [0]
  st.anims.clear()
}

// ── 人 ───────────────────────────────────────────────────────────────

function placeFighter(g: THREE.Group, a: Anim) {
  // 交锋画面里的局外人整个不画
  g.visible = !a.hidden
  g.position.set(a.x, a.y, a.z)
  g.rotation.y = a.face
}

/** 头顶名牌：名字 + 血条，直接改 DOM（不走 React 渲染） */
function paintTag(
  el: HTMLDivElement | null,
  bar: HTMLDivElement | null,
  a: Anim,
  max: number | undefined,
  duel: boolean,
) {
  if (!el) return
  // 交锋画面里名字和血条在上方的大面板上，头顶的不再显示
  el.style.opacity = String(a.hidden || duel ? 0 : a.tag)
  // 两人名牌挨得近：被打的那个往上错开一行
  el.style.transform = a.tagUp ? 'translateY(-30px)' : ''
  // 地图视角：没轮到的人也挂一条小血条（战棋地图上人人头上有血条），名字只给当事人
  const mini = !duel && !a.hidden && a.tag <= 0.01 && a.dieAt < 0
  if (mini) el.style.opacity = '0.9'
  el.style.display = (a.tag > 0.01 || mini) && !a.hidden ? 'block' : 'none'
  const name = el.firstElementChild as HTMLElement | null
  if (name) name.style.display = mini ? 'none' : 'block'
  el.style.minWidth = mini ? '40px' : '72px'
  el.style.padding = mini ? '2px 3px' : ''
  if (bar && max) bar.style.width = `${Math.max(0, Math.min(1, (a.hp ?? max) / max)) * 100}%`
  const stBar = el.querySelector<HTMLElement>('[data-k=st]')
  if (stBar) stBar.style.width = `${a.st * 100}%`
}

// ── 动画片段 ─────────────────────────────────────────────────────────

/** 每个流派出招用哪个片段；contact = 片段里刃到人的时刻（秒），对齐时间表的命中时刻 */
const ATTACK_CLIP: Partial<Record<VrmGear, AttackClip>> = {
  murmillo: { clip: 'Sword_A', contact: 0.3, travel: 0.15 },
  thraex: { clip: 'Sword_Attack', contact: 0.72 },
  barbarian: { clip: 'Sword_Attack', contact: 0.72 },
  hoplo: { clip: 'Spear_Thrust', contact: SPEAR_THRUST.contact },
  archer: { clip: 'Bow_Shot', contact: BOW_SHOT.release, sync: 'release' },
  veles: { clip: 'OverhandThrow', contact: 0.7 },
  pugil: { clip: 'Punch_Cross', contact: 0.4 },
}
type AttackClip = {
  clip: string
  contact: number
  travel?: number
  /** 片段里的 contact 对齐出招的哪一刻：默认命中（投掷是离手）；strike = 开始出手；release = 离手 */
  sync?: 'strike' | 'release'
}
/** 调动作用：截图脚本通过 window.__forceClip 强制所有出招用某个片段 */
const DEBUG_CLIP: { over?: { clip: string; contact: number; travel?: number } } = {}

/**
 * 特殊招式的专属动作（近战流派才换；弓和投枪照常出手）：
 * 拳：重招 = 勾拳，冷拳、连击、反击 = 左手刺拳；剑：换一种挥法，看得出不是平常那一下。
 */
function skillClip(
  skill: string | undefined,
  gear: VrmGear,
): { clip: string; contact: number; travel?: number; gap?: number } | undefined {
  if (!skill || gear === 'archer' || gear === 'veles') return undefined
  if (skill === '快速拳击') return { clip: 'Punch_Jab', contact: 0.2 }
  if (gear === 'pugil')
    return HEAVY_SKILLS.has(skill)
      ? { clip: 'Hook', contact: 0.3 }
      : { clip: 'Punch_Jab', contact: 0.2 }
  // 剑：平时原地劈的换成跨步横斩，平时跨步横斩的换成原地重劈。
  // （库里的 Sword_Regular_B/C 是贴地扫腿，接在格子战斗里像摔倒，不用）
  return gear === 'murmillo'
    ? { clip: 'Sword_Attack', contact: 0.72 }
    : { clip: 'Sword_A', contact: 0.3, travel: 0.5, gap: 1.3 }
}

/** 右手拿着能收起来的兵器的流派（拳套脱不下来，弓手和投枪手本来就是远程） */
const HAND_WEAPON = new Set<VrmGear>(['murmillo', 'thraex', 'barbarian', 'hoplo'])
/** 右手拿长杆的流派：平时竖着拿 */
const POLE_GEAR = new Set<VrmGear>(['hoplo', 'veles'])
/** 换上投枪 / 弓的近战斗士：没有弓的片段，都按过肩投掷演（脱手对齐离手时刻） */
const PROXY_CLIP = { clip: 'OverhandThrow', contact: 0.7, sync: 'strike' as const }

function attackClipOf(a: Anim | undefined, gear: VrmGear): AttackClip | undefined {
  if (DEBUG_CLIP.over) return DEBUG_CLIP.over
  if (a?.attackProxy) return PROXY_CLIP
  return skillClip(a?.attackSkill, gear) ?? ATTACK_CLIP[gear]
}

/** 交锋时两人中心至少隔多远（米）：按出招够得着的距离定，拳头短一些 */
const DUEL_GAP: Partial<Record<VrmGear, number>> & { default: number } = {
  default: 1.7,
  pugil: 1.45,
  murmillo: 1.8,
  // 长枪：枪尖送到头离身体两米出头
  hoplo: 2.2,
}
/** 跃进时离地最高多少米 */
const LEAP_HEIGHT = 1.3
/** 落地扬起的沙圈：持续多久（秒）、最后多大（米） */
const LEAP_RING = { dur: 0.5, size: 1.5 }
/** 闪避时脚下滑开多远（米）：往后、往自己左手边 */
const DODGE_SLIDE = { back: 0.3, side: 0.45 }
/**
 * 挡格片段：lead = 片段开头到「兵器 / 盾抬到位」那一帧（秒），对齐对方的命中时刻；
 * show = 演多久（之后回到待机）。Sword_Block 第 3 帧抬到位、撑到第 20 帧；Shield_OneShot 第 6 帧到位
 */
const GUARD_CLIP = {
  parry: { clip: 'Sword_Block', lead: 0.12, show: 0.95 },
  shield: { clip: 'Shield_OneShot', lead: 0.2, show: 0.8 },
} as const
/** 挡格火花：迸在守方身前多远（米）、多高（米） */
const GUARD_SPARK = { ahead: 0.45, height: 1.35 }
/** 待机架势 */
const IDLE_CLIP: Record<VrmGear, string> = {
  murmillo: 'Sword_Idle',
  thraex: 'Sword_Idle',
  barbarian: 'Sword_Idle',
  hoplo: 'Sword_Idle',
  veles: 'Sword_Idle',
  archer: 'Idle_Loop',
  pugil: 'Punch_Guard',
}
/** 跑步片段一个循环（两步）跑多远（米）：步子和走过的距离对上，脚才不滑 */
const JOG = { clip: 'Jog_Fwd_Loop', cycle: 0.933, stride: 2.9 }
const DEATH_RATE = 1.35

/** 出招进度 t（0..1）对应片段里的第几秒 */
function attackClipTime(gear: VrmGear, t: number, over?: AttackClip) {
  const spec = VRM_ATTACK[gear]
  const ac = over ?? ATTACK_CLIP[gear]!
  // 投掷：片段里脱手的那一刻对齐「离手」，不是对齐命中（东西还要飞一会儿）
  const sync =
    ac.sync === 'strike'
      ? spec.strikeFrom
      : spec.kind === 'throw' || ac.sync === 'release'
        ? (spec.release ?? spec.hit)
        : spec.hit
  return Math.max(0, (t - sync) * spec.dur + ac.contact)
}

/** 这个人这一刻该播什么片段（没有合适的片段返回 null：照旧用手摆姿势） */
function wantOf(a: Anim, gear: VrmGear, T: number, salt: number): Want | null {
  if (a.dieAt > 0) return { clip: 'Death01', time: (T - a.dieAt) * DEATH_RATE, fade: 0.08 }
  // 被打翻（沉重打击、擒抱）：仰面摔出去，躺到下一回合爬起来
  if (a.stunAt !== undefined)
    return { clip: 'Hit_Knockback', time: T - a.stunAt, key: a.stunAt, fade: 0.05 }
  const ac = attackClipOf(a, gear)
  const spec = VRM_ATTACK[gear]
  const at = T - a.attackAt
  if (at >= 0 && at < spec.dur + 0.35) {
    if (!ac) return null
    return {
      clip: ac.clip,
      time: attackClipTime(gear, at / spec.dur, ac),
      travel: ac.travel,
      key: a.attackAt,
      fade: 0.12,
    }
  }
  const gc = GUARD_CLIP[a.guardKind]
  const gt = T - (a.guardAt - gc.lead)
  if (gt >= 0 && gt < gc.show) return { clip: gc.clip, time: gt, key: a.guardAt, fade: 0.06 }
  const dg = T - (a.dodgeAt - DODGE.peak)
  if (dg >= 0 && dg < DODGE.dur) return { clip: 'Dodge', time: dg, key: a.dodgeAt, fade: 0.06 }
  const ht = T - a.hurtAt
  if (ht >= 0 && ht < 0.33) return { clip: 'Hit_Chest', time: ht, key: a.hurtAt, fade: 0.05 }
  if (a.leap >= 0) return { clip: 'Leap', time: a.leap * LEAP.dur, fade: 0.08 }
  if (a.speed > 0.05) {
    const walked = (a.phase / (Math.PI * 2)) * 1.15
    return { clip: JOG.clip, time: (walked / JOG.stride) * JOG.cycle, loop: true, fade: 0.18 }
  }
  // 每个人的待机错开一点，不然全场一起呼吸
  return { clip: IDLE_CLIP[gear], time: T + salt, loop: true, fade: 0.25 }
}

function Fighter3D({
  f,
  stage,
  gear,
  fluid,
  clips,
}: {
  f: Battle3DFighter
  stage: Stage
  gear: VrmGear
  fluid: boolean
  /** 用动画片段（加载好了才开） */
  clips: boolean
}) {
  const driver = useMemo(() => new ClipDriver(), [])
  const salt = useMemo(() => {
    let h = 0
    for (const ch of f.id) h = (h * 31 + ch.charCodeAt(0)) % 997
    return h / 100
  }, [f.id])
  const clip = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      if (!a) return null
      const w = wantOf(a, gear, stage.T, salt)
      return w ? driver.update(stage.T, w) : null
    },
    [stage, f.id, gear, salt, driver],
  )
  const fxPose = useMemo<{ p: ClipPose | null }>(() => ({ p: null }), [])
  const clipAt = useMemo(
    () => (t: number) => {
      // 要和 wantOf 选的是同一个片段：不然量完刀光摆回来时，装备和身体各摆各的
      const ac = attackClipOf(stage.anims.get(f.id), gear)
      if (!ac) return null
      fxPose.p ??= emptyPose()
      return sampleClip(fxPose.p, ac.clip, attackClipTime(gear, t, ac), false, ac.travel ?? 1)
        ? fxPose.p
        : null
    },
    [gear, fxPose, stage, f.id],
  )
  const g = useRef<THREE.Group>(null)
  const chest = useRef<THREE.Object3D | null>(null)
  // 登记放在副作用里（渲染阶段会被严格模式跑两遍，登记到的可能是被丢掉的那份）
  useEffect(() => {
    stage.chests.set(f.id, chest)
    return () => {
      stage.chests.delete(f.id)
    }
  }, [stage, f.id])
  const tag = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const tagG = useRef<THREE.Group>(null)
  const attack = useMemo(
    () => ({
      cycle: 1e6,
      impact: true,
      push: false,
      asRanged: () => !!stage.anims.get(f.id)?.attackProxy,
      clash: () => !!stage.anims.get(f.id)?.attackBlocked,
      time: () => stage.T - (stage.anims.get(f.id)?.attackAt ?? LONG_AGO),
    }),
    [stage, f.id],
  )
  const hurt = useMemo(
    () => ({
      cycle: 1e6,
      at: 0,
      time: () => stage.T - (stage.anims.get(f.id)?.hurtAt ?? LONG_AGO),
    }),
    [stage, f.id],
  )
  const now = useMemo(() => () => stage.T, [stage])
  const motion = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return { speed: a?.speed ?? 0, phase: a?.phase ?? 0 }
    },
    [stage, f.id],
  )
  // 换上投枪 / 弓出手的那一下，手里原来的剑先收起来
  const hideWeapon = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      if (!a?.attackProxy) return false
      const at = stage.T - a.attackAt
      return at > -0.3 && at < VRM_ATTACK[gear].dur + 0.2
    },
    [stage, f.id, gear],
  )
  // 弓弦跟着拉弓片段走：搭箭后拉开，松弦那一刻弹回去
  const bowDraw = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      const ac = attackClipOf(a, gear)
      if (!a || ac?.clip !== 'Bow_Shot') return 0
      const at = stage.T - a.attackAt
      const spec = VRM_ATTACK[gear]
      if (at < 0 || at > spec.dur) return 0
      const t = attackClipTime(gear, at / spec.dur, ac)
      return t < BOW_SHOT.release ? ease((t - BOW_SHOT.nock) / (BOW_SHOT.full - BOW_SHOT.nock)) : 0
    },
    [stage, f.id, gear],
  )
  // 长枪 / 投枪：不出手的时候杆子竖着拿（跟着手腕甩的话，跑起来会横穿脑袋和腰）
  const carry = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      if (!a || a.dieAt > 0 || a.stunAt !== undefined) return 0
      const at = stage.T - a.attackAt
      const end = VRM_ATTACK[gear].dur + 0.3
      if (at < -0.05 || at > end) return 1
      return 1 - Math.min(ease((at + 0.05) / 0.15), ease((end - at) / 0.25))
    },
    [stage, f.id, gear],
  )
  // 倒地片段里人躺平之后，盾也跟着放平
  const shieldFlat = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return a && a.dieAt > 0 ? ease((stage.T - a.dieAt - 0.9) / 0.5) : 0
    },
    [stage, f.id],
  )
  const down = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return a && a.dieAt > 0 ? stage.T - a.dieAt : -1
    },
    [stage, f.id],
  )
  const spot = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return { glow: a?.glow ?? 0, dim: a?.dim ?? 0 }
    },
    [stage, f.id],
  )
  // 死没死：变了才重渲染一次（光圈变灰要换属性）
  const [dead, setDead] = useState(false)
  useFrame(() => {
    const a = stage.anims.get(f.id)
    if (!a || !g.current) return
    placeFighter(g.current, a)
    tagG.current?.position.set(a.x, a.y, a.z)
    paintTag(tag.current, bar.current, a, f.maxHp, !!stage.duel)
    const d = a.dieAt > 0
    if (d !== dead) setDead(d)
  })
  const color = f.side === 'blue' ? TEAM_BLUE : TEAM_RED
  return (
    <>
      <VrmFighter
        instance={f.id}
        gear={gear}
        url={vrmUrl(gear)}
        team={color}
        attack={attack}
        hurt={hurt}
        halo
        down={dead}
        fluid={fluid}
        motion={fluid ? motion : undefined}
        time={now}
        spot={spot}
        placeRef={g}
        chestRef={chest}
        downTime={clips ? undefined : down}
        shieldFlat={clips ? shieldFlat : undefined}
        bowDraw={clips && gear === 'archer' ? bowDraw : undefined}
        hideWeapon={HAND_WEAPON.has(gear) ? hideWeapon : undefined}
        carry={clips && POLE_GEAR.has(gear) ? carry : undefined}
        clip={clips ? clip : undefined}
        clipAt={clips ? clipAt : undefined}
      />
      {f.name && (
        <group ref={tagG}>
          <Html
            position={[0, 2.35, 0]}
            center
            zIndexRange={[20, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <div
              ref={tag}
              style={{ display: 'none', minWidth: 72 }}
              className="hide-on-impact bg-night-900/75 px-2 py-0.5 text-center text-[13px] leading-tight font-bold whitespace-nowrap text-white"
            >
              <div>{f.name}</div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden bg-night-600/80">
                <div ref={bar} className="h-full" style={{ width: '100%', background: color }} />
              </div>
              <div className="mt-px h-1 w-full overflow-hidden bg-night-600/80">
                <div data-k="st" className="h-full bg-gold-400" style={{ width: '100%' }} />
              </div>
            </div>
          </Html>
        </group>
      )}
    </>
  )
}

// ── 指示线 ───────────────────────────────────────────────────────────

/** 指示线：杆（长 1，沿 +z，按距离拉长）+ 固定大小的箭头 */
const SHAFT_GEO = new THREE.PlaneGeometry(0.09, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)
const HEAD_GEO = (() => {
  const s = new THREE.Shape()
  s.moveTo(-0.17, 0)
  s.lineTo(0.17, 0)
  s.lineTo(0, 0.32)
  s.closePath()
  return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2)
})()
const HEAD_LEN = 0.32

function paintArrow(
  g: THREE.Group,
  shaft: THREE.Mesh,
  head: THREE.Mesh,
  mat: THREE.MeshBasicMaterial,
  st: Stage,
  fighters: readonly Battle3DFighter[],
) {
  const att = attackAt(st.tl, st.T)
  const show = att ? (st.T - (att.strike - PACE.aim)) / 0.08 : 0
  const gone = att ? (st.T - (att.hit + 0.15)) / 0.15 : 1
  const o = Math.min(1, Math.max(0, show)) * (1 - Math.min(1, Math.max(0, gone)))
  g.visible = !!att && o > 0.01
  if (!att || !g.visible) return
  const a = st.anims.get(att.id)
  const b = st.anims.get(att.target)
  if (!a || !b) return
  const side = fighters.find((f) => f.id === att.id)?.side
  mat.color.set(side === 'blue' ? TEAM_BLUE : TEAM_RED)
  mat.opacity = 0.85 * o
  const dx = b.x - a.x
  const dz = b.z - a.z
  const d = Math.hypot(dx, dz) || 1
  // 从脚下光圈外沿画到对手光圈外沿
  const len = Math.max(HEAD_LEN + 0.05, d - 0.9)
  g.position.set(a.x + (dx / d) * 0.45, 0.03, a.z + (dz / d) * 0.45)
  g.rotation.y = Math.atan2(dx, dz)
  shaft.scale.z = len - HEAD_LEN
  head.position.z = len - HEAD_LEN
}

function AimLine({ stage, fighters }: { stage: Stage; fighters: readonly Battle3DFighter[] }) {
  const g = useRef<THREE.Group>(null)
  const shaft = useRef<THREE.Mesh>(null)
  const head = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  )
  useFrame(() => {
    if (g.current && shaft.current && head.current)
      paintArrow(g.current, shaft.current, head.current, mat, stage, fighters)
  })
  return (
    <group ref={g} visible={false}>
      <mesh ref={shaft} geometry={SHAFT_GEO} material={mat} renderOrder={2} />
      <mesh ref={head} geometry={HEAD_GEO} material={mat} renderOrder={2} />
    </group>
  )
}

// ── 地图上的行走格子 ───────────────────────────────────────────────────

const TILE_GEO = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)
const TILE_MAX = 16

/** 有人走位时，把他还没走到的格子按阵营色铺亮（终点最亮）：一眼看出他要去哪 */
function PathTiles({ stage, fighters }: { stage: Stage; fighters: readonly Battle3DFighter[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const sideOf = useMemo(() => new Map(fighters.map((f) => [f.id, f.side])), [fighters])
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }),
    [],
  )
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), c: new THREE.Color() }), [])
  useFrame(() => {
    const im = ref.current
    if (!im) return
    let n = 0
    const turn = turnAt(stage.tl, stage.T)
    const mv = turn && !stage.duel ? moveAt(stage.tl, turn.actor, stage.T) : undefined
    if (mv && stage.T < mv.t1) {
      const cells = mv.path.length - 1
      const u = stage.T < mv.walk ? 0 : ((stage.T - mv.walk) / (mv.t1 - mv.walk)) * cells
      tmp.c.set(sideOf.get(mv.id) === 'red' ? TEAM_RED : TEAM_BLUE)
      for (let i = Math.max(1, Math.ceil(u)); i <= cells && n < TILE_MAX; i++) {
        const [x, z] = stage.toWorld(mv.path[i][0], mv.path[i][1])
        tmp.m.makeTranslation(x, 0.02, z)
        im.setMatrixAt(n, tmp.m)
        // 终点用本色，途经的格子淡一些
        im.setColorAt(n, i === cells ? tmp.c : tmp.c.clone().lerp(new THREE.Color('#ffffff'), 0.45))
        n++
      }
      im.instanceMatrix.needsUpdate = true
      if (im.instanceColor) im.instanceColor.needsUpdate = true
    }
    im.count = n
  })
  return <instancedMesh ref={ref} args={[TILE_GEO, mat, TILE_MAX]} frustumCulled={false} />
}

// ── 交锋画面的血条面板 ─────────────────────────────────────────────────

/**
 * 交锋画面上方左右各一块：名字、血条、血量数字（屏幕上谁在左边，谁就用左边那块）。
 * 每帧直接改 DOM，不走 React 渲染。
 */
function DuelPanels({ stage, fighters }: { stage: Stage; fighters: readonly Battle3DFighter[] }) {
  const root = useRef<HTMLDivElement>(null)
  const byId = useMemo(() => new Map(fighters.map((f) => [f.id, f])), [fighters])
  useFrame(() => {
    const el = root.current
    if (!el) return
    const d = stage.duel
    el.style.display = d ? 'flex' : 'none'
    if (!d) return
    d.forEach((id, i) => {
      const f = byId.get(id)
      const a = stage.anims.get(id)
      const box = el.children[i] as HTMLElement | undefined
      if (!f || !a || !box) return
      const max = f.maxHp ?? 1
      const hp = Math.max(0, Math.round(a.hp ?? max))
      const color = f.side === 'blue' ? TEAM_BLUE : TEAM_RED
      box.style.boxShadow = `inset 0 3px 0 ${color}`
      const [name, bar, num] = [
        box.querySelector<HTMLElement>('[data-k=name]'),
        box.querySelector<HTMLElement>('[data-k=bar]'),
        box.querySelector<HTMLElement>('[data-k=num]'),
      ]
      if (name && name.textContent !== (f.name ?? '')) name.textContent = f.name ?? ''
      if (bar) {
        bar.style.width = `${Math.min(1, hp / max) * 100}%`
        bar.style.background = color
      }
      const stBar = box.querySelector<HTMLElement>('[data-k=st]')
      if (stBar) stBar.style.width = `${a.st * 100}%`
      const text = `${hp} / ${Math.round(max)}`
      if (num && num.textContent !== text) num.textContent = text
    })
  })
  const panel = (right: boolean) => (
    <div
      className={`cut-card w-[30%] max-w-[260px] min-w-[150px] bg-night-900/85 px-4 pt-2 pb-1.5 text-white [--cut:10px] ${right ? 'text-right' : ''}`}
    >
      <div data-k="name" className="truncate text-[14px] leading-tight font-black tracking-wide" />
      <div className="cut mt-1 h-2.5 w-full overflow-hidden bg-night-600/80 [--cut:4px]">
        <div
          data-k="bar"
          className={`h-full transition-[width] duration-300 ${right ? 'ml-auto' : ''}`}
        />
      </div>
      {/* 体力条：细一点、琥珀色，和血条分得开 */}
      <div className="cut mt-1 h-1.5 w-full overflow-hidden bg-night-600/80 [--cut:3px]">
        <div
          data-k="st"
          className={`h-full bg-gold-400 transition-[width] duration-300 ${right ? 'ml-auto' : ''}`}
        />
      </div>
      <div data-k="num" className="num mt-0.5 text-[15px] leading-tight text-gold-200" />
    </div>
  )
  return (
    <Html
      fullscreen
      // 铺满画布：不跟着场景里的点走
      calculatePosition={(_o, _c, size) => [size.width / 2, size.height / 2]}
      zIndexRange={[20, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div
        ref={root}
        style={{ display: 'none' }}
        className="hide-on-impact absolute inset-x-0 top-[7%] justify-between px-[5%]"
      >
        {panel(false)}
        {panel(true)}
      </div>
    </Html>
  )
}

// ── 招式名 ───────────────────────────────────────────────────────────

/**
 * 特殊招式亮名字：画面中上方一条斜带，阵营色底、白字，弹出来停一下再收。
 * 每帧直接改 DOM。
 */
function SkillBanner({
  stage,
  fighters,
  label,
}: {
  stage: Stage
  fighters: readonly Battle3DFighter[]
  label: (name: string) => string
}) {
  const root = useRef<HTMLDivElement>(null)
  const sideOf = useMemo(() => new Map(fighters.map((f) => [f.id, f.side])), [fighters])
  const nameOf = useMemo(() => new Map(fighters.map((f) => [f.id, f.name ?? ''])), [fighters])
  useFrame(() => {
    const el = root.current
    if (!el) return
    const k = skillAt(stage.tl, stage.T)
    if (!k) {
      el.style.display = 'none'
      return
    }
    const age = stage.T - k.t
    // 0.12 秒弹到 110% 再回 100%，最后 0.2 秒淡出
    const pop = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : Math.max(1, 1.1 - (age - 0.12) * 0.8)
    el.style.display = 'flex'
    el.style.opacity = String(Math.min(1, (SKILL_SHOW - age) / 0.2))
    el.style.transform = `translateX(-50%) scale(${pop})`
    el.style.background = sideOf.get(k.id) === 'red' ? TEAM_RED : TEAM_BLUE
    const [who, what] = [el.children[0] as HTMLElement, el.children[1] as HTMLElement]
    const n = nameOf.get(k.id) ?? ''
    if (who.textContent !== n) who.textContent = n
    const text = label(k.name)
    if (what.textContent !== text) what.textContent = text
  })
  return (
    <Html
      fullscreen
      calculatePosition={(_o, _c, size) => [size.width / 2, size.height / 2]}
      zIndexRange={[20, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div
        ref={root}
        style={{ display: 'none' }}
        className="hide-on-impact cut absolute top-[27%] left-1/2 items-baseline gap-3 border-y-2 border-gold-400 px-10 py-1 whitespace-nowrap text-white [--cut:14px]"
      >
        <span className="text-[13px] font-bold text-gold-200" />
        <span className="text-[26px] leading-tight font-black tracking-wider [text-shadow:0_2px_0_rgba(0,0,0,.5)]" />
      </div>
    </Html>
  )
}

// ── 飞行物 ───────────────────────────────────────────────────────────

/**
 * 箭和投枪（弓手、投枪手，和中途换上远程武器的人）：离手后真的飞到目标那里。
 * 命中 → 插在目标身上，跟着他的胸口动（倒下也跟着）；
 * 落空 → 从身边擦过去，斜插在后面的沙地上；被挡 → 磕在盾上弹开，平躺在脚边。
 * 落地的一直留到打完。每一支在任何时刻的位置都是从时间表重新算的，拖进度、逐帧截图都一样。
 */
const MISSILE = {
  /** 最多同时画多少支（多了丢最早的） */
  max: 36,
  /** 落空后从擦过身边到扎进沙地 */
  land: 0.25,
  /** 被挡后弹开落地 */
  drop: 0.4,
  /** 物体原点（杆的中点）到尖的距离 */
  half: { javelin: 0.81, arrow: 0.46 },
  /** 落地时尖扎进沙里多深 */
  sink: { javelin: 0.22, arrow: 0.12 },
  /** 一个人身上最多留几支（再多像刺猬） */
  perBody: 3,
  /** 投枪太长，一直横在身前很怪：插这么久就脱落（箭短，留着） */
  javelinStay: 1.4,
  /** 脱落时缩没的时间 */
  shed: 0.25,
} as const

function missileGeo(kind: 'javelin' | 'arrow') {
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex)
    const n = g.getAttribute('position').count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(a, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    return g.toNonIndexed()
  }
  const parts: THREE.BufferGeometry[] = []
  if (kind === 'javelin') {
    parts.push(
      paint(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 6).rotateX(Math.PI / 2), '#8A5A2B'),
      paint(
        new THREE.ConeGeometry(0.05, 0.18, 6).rotateX(Math.PI / 2).translate(0, 0, 0.72),
        '#D8DDE3',
      ),
    )
  } else {
    parts.push(
      paint(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 5).rotateX(Math.PI / 2), '#8A5A2B'),
      paint(
        new THREE.ConeGeometry(0.03, 0.1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.41),
        '#D8DDE3',
      ),
    )
    // 尾羽：两片交叉的小片
    for (const r of [0, Math.PI / 2]) {
      const f = new THREE.PlaneGeometry(0.09, 0.16).rotateX(Math.PI / 2).rotateZ(r)
      parts.push(paint(f.translate(0, 0, -0.3), '#F2EDE2'))
    }
  }
  // 手工拼成一个几何体：一支只占一次绘制
  const total = parts.reduce((n, g) => n + g.getAttribute('position').count, 0)
  const pos = new Float32Array(total * 3)
  const col = new Float32Array(total * 3)
  let o = 0
  for (const g of parts) {
    pos.set(g.getAttribute('position').array as Float32Array, o)
    col.set(g.getAttribute('color').array as Float32Array, o)
    o += g.getAttribute('position').count * 3
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return out
}
const MISSILE_GEO = { javelin: missileGeo('javelin'), arrow: missileGeo('arrow') }
const MISSILE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })

/** 0..1 的固定「随机」数：同一招每次算出来都一样 */
function jitter(seed: number, n: number) {
  const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const _m = {
  from: new THREE.Vector3(),
  to: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  side: new THREE.Vector3(),
  p: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  mat: new THREE.Matrix4(),
  inv: new THREE.Matrix4(),
  one: new THREE.Vector3(1, 1, 1),
  fwd: new THREE.Vector3(0, 0, 1),
}

/** 让物体的 +Z（尖）朝 dir */
function aim(q: THREE.Quaternion, dir: THREE.Vector3) {
  return q.setFromUnitVectors(_m.fwd, _m.dir.copy(dir).normalize())
}

/** 把一支箭 / 投枪摆到时刻 T 该在的地方；返回 false = 这一刻不画 */
function placeMissile(
  m: THREE.Mesh,
  att: TLAttack,
  stage: Stage,
  stuck: WeakMap<TLAttack, THREE.Matrix4>,
) {
  const T = stage.T
  const rel = att.release
  if (rel === undefined || T < rel) {
    stuck.delete(att)
    return false
  }
  const kind = att.proxy ?? (att.gear === 'archer' ? 'arrow' : 'javelin')
  m.geometry = MISSILE_GEO[kind]
  m.scale.setScalar(1)
  const seed = att.t0
  // 出手和命中时两人站在哪（之后人走开了，落地的那支也不跟着跑）
  const pa = placeAt(stage.tl, att.id, rel)
  const pb = placeAt(stage.tl, att.target, att.hit)
  const [ax, az] = stage.toWorld(pa.x, pa.y)
  const [bx, bz] = stage.toWorld(pb.x, pb.y)
  const from = _m.from.set(ax, 1.45 + elevationAt(stage.platforms, ax, az), az)
  const flat = _m.side.set(bx - ax, 0, bz - az)
  const len = flat.length() || 1
  flat.divideScalar(len)
  // 侧向（落空往哪边偏）
  const sx = -flat.z
  const sz = flat.x
  const sign = jitter(seed, 1) < 0.5 ? -1 : 1
  const res = att.result ?? 'miss'
  const chest = stage.chests.get(att.target)?.current
  const lift = elevationAt(stage.platforms, bx, bz)
  const to = _m.to.set(bx, 1.15 + lift, bz)
  if (res === 'hit' && chest) {
    chest.updateWorldMatrix(true, false)
    to.setFromMatrixPosition(chest.matrixWorld)
    to.y += (jitter(seed, 2) - 0.5) * 0.2
  } else if (res === 'miss') {
    to.set(bx + sx * sign * 0.5, 1.3 + lift, bz + sz * sign * 0.5)
  } else if (res === 'block') {
    to.set(bx - flat.x * 0.42, 1.1 + lift, bz - flat.z * 0.42)
  }
  const arc = kind === 'javelin' ? Math.min(1.4, len * 0.1) : Math.min(0.5, len * 0.03)
  const span = Math.max(0.05, att.hit - rel)
  const fly = (k: number, out: THREE.Vector3) =>
    out
      .copy(from)
      .lerp(to, k)
      .setY(from.y + (to.y - from.y) * k + arc * 4 * k * (1 - k))
  if (T < att.hit) {
    // 在空中
    stuck.delete(att)
    const k = (T - rel) / span
    fly(k, m.position)
    fly(k + 0.02, _m.p)
    aim(m.quaternion, _m.p.sub(m.position))
    m.visible = !IMPACT_ON.value
    return true
  }
  // 飞到头那一刻的方向
  fly(1, _m.p)
  const endDir = fly(0.98, new THREE.Vector3()).sub(_m.p).negate().normalize()
  if (res === 'hit') {
    // 插在身上：命中那一刻记下相对胸口的位置，之后跟着胸口走
    if (!chest) return false
    const gone = kind === 'javelin' ? (T - att.hit - MISSILE.javelinStay) / MISSILE.shed : 0
    if (gone >= 1) return false
    let local = stuck.get(att)
    if (!local) {
      // 尖停在胸口正中：露在外面的只有杆，不从背后穿出来
      const tip = _m.p.copy(to)
      const pos = tip.addScaledVector(endDir, -MISSILE.half[kind])
      _m.mat.compose(pos, aim(_m.q, endDir), _m.one)
      local = _m.inv.copy(chest.matrixWorld).invert().multiply(_m.mat).clone()
      stuck.set(att, local)
    }
    _m.mat.multiplyMatrices(chest.matrixWorld, local)
    _m.mat.decompose(m.position, m.quaternion, _m.p)
    if (gone > 0) m.scale.setScalar(1 - gone)
    // 交锋画面里被藏起来的人，身上的也不画
    m.visible = !stage.anims.get(att.target)?.hidden
    return true
  }
  const since = T - att.hit
  if (res === 'miss') {
    // 擦过身边，扎进后面的沙地
    const far = 1.4 + jitter(seed, 3) * 1.6
    const gx = to.x + flat.x * far
    const gz = to.z + flat.z * far
    const k = Math.min(1, since / MISSILE.land)
    const down = new THREE.Vector3(flat.x, -0.75 - jitter(seed, 4) * 0.4, flat.z).normalize()
    // 尖落在地面下一点
    const tipY = to.y * (1 - k * k) - MISSILE.sink[kind] * k
    _m.p.set(to.x + (gx - to.x) * k, tipY, to.z + (gz - to.z) * k)
    const d = endDir.lerp(down, k).normalize()
    aim(m.quaternion, d)
    m.position.copy(_m.p).addScaledVector(d, -MISSILE.half[kind] + (1 - k) * MISSILE.half[kind])
  } else {
    // 磕在盾上：弹回来一点，打着转掉到脚边躺平
    const k = Math.min(1, since / MISSILE.drop)
    const back = 0.35 + jitter(seed, 3) * 0.4
    const off = (jitter(seed, 4) - 0.5) * 0.9
    const yaw = jitter(seed, 5) * Math.PI * 2
    const lie = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
    const spin = new THREE.Vector3(
      Math.sin(yaw + (1 - k) * 7),
      (1 - k) * 0.8,
      Math.cos(yaw + (1 - k) * 7),
    )
    aim(m.quaternion, k < 1 ? endDir.lerp(spin, Math.min(1, k * 3)).normalize() : lie)
    m.position.set(
      to.x - flat.x * back * k + sx * off * k,
      Math.max(0.03, to.y * (1 - k * k) + Math.sin(k * Math.PI) * 0.25),
      to.z - flat.z * back * k + sz * off * k,
    )
  }
  m.visible = true
  return true
}

const RING_GEO = new THREE.RingGeometry(0.78, 1, 40).rotateX(-Math.PI / 2)
const RING_MAT = new THREE.MeshBasicMaterial({
  color: '#fff3d0',
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
})

/** 跃进落地：脚下炸开一圈沙尘（按时间表无状态重算） */
function LeapRing({ stage }: { stage: Stage }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = ref.current
    if (!m) return
    m.visible = false
    for (const list of stage.tl.moves.values())
      for (const mv of list) {
        const t = stage.T - mv.t1
        if (mv.leap === undefined || t < 0 || t > LEAP_RING.dur) continue
        const k = t / LEAP_RING.dur
        const [gx, gy] = mv.path[mv.path.length - 1]
        const [x, z] = stage.toWorld(gx, gy)
        const s = 0.35 + (LEAP_RING.size - 0.35) * (1 - (1 - k) * (1 - k))
        m.visible = true
        m.position.set(x, elevationAt(stage.platforms, x, z) + 0.04, z)
        m.scale.set(s, 1, s)
        RING_MAT.opacity = 0.85 * (1 - k)
      }
  })
  return <mesh ref={ref} geometry={RING_GEO} material={RING_MAT} visible={false} renderOrder={3} />
}

/** 挡格的火花：刃口相撞 / 盾面挨了一下，在守方身前迸开（按时间表无状态重算） */
function GuardSparks({ stage }: { stage: Stage }) {
  const at = useRef<[number, number, number]>([0, -10, 0])
  const age = () => {
    let best: number | null = null
    for (const [id, list] of stage.tl.guards) {
      for (const g of list) {
        const t = stage.T - g.t
        if (t < 0 || t > 0.5 || (best !== null && t >= best)) continue
        const me = stage.anims.get(id)
        const foe = stage.anims.get(g.by)
        if (!me || !foe) continue
        const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1
        const k = Math.min(GUARD_SPARK.ahead, d / 2)
        at.current = [
          me.x + ((foe.x - me.x) / d) * k,
          me.y + GUARD_SPARK.height,
          me.z + ((foe.z - me.z) / d) * k,
        ]
        best = t
      }
    }
    return best
  }
  return <SparksAt age={age} at={() => at.current} />
}

function Missiles({ stage }: { stage: Stage }) {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const stuck = useMemo(() => new WeakMap<TLAttack, THREE.Matrix4>(), [])
  useFrame(() => {
    let n = 0
    const onBody = new Map<string, number>()
    // 从最近的往前数：超出上限的旧的不画
    for (let i = stage.tl.attacks.length - 1; i >= 0 && n < MISSILE.max; i--) {
      const att = stage.tl.attacks[i]
      if (!att.ranged) continue
      if (att.result === 'hit' && stage.T >= att.hit) {
        const c = (onBody.get(att.target) ?? 0) + 1
        onBody.set(att.target, c)
        if (c > MISSILE.perBody) continue
      }
      const m = refs.current[n]
      if (!m) break
      if (placeMissile(m, att, stage, stuck)) n++
    }
    for (let i = n; i < MISSILE.max; i++) {
      const m = refs.current[i]
      if (m) m.visible = false
    }
    // 截图脚本查位置用
    if (stage.clock)
      (window as { __missiles?: unknown }).__missiles = refs.current
        .slice(0, n)
        .map((m) => (m ? [...m.position.toArray().map((v) => +v.toFixed(2)), m.visible] : null))
  })
  return (
    <>
      {Array.from({ length: MISSILE.max }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          geometry={MISSILE_GEO.arrow}
          material={MISSILE_MAT}
          visible={false}
          frustumCulled={false}
        />
      ))}
    </>
  )
}

// ── 镜头：侧面跟拍 ───────────────────────────────────────────────────

const deg = (d: number) => (d * Math.PI) / 180
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** 侧面跟拍的参数 */
const SIDE = {
  /** 俯角：从低往高试 */
  pitches: [22, 26, 30, 36, 42, 50].map(deg),
  /** 全场镜头的俯角：人散得开时镜头得退到看台上空，再不行就一路抬高 */
  widePitches: [45, 50, 55, 60, 66, 72].map(deg),
  /** 交锋画面里人最多占屏高多少 */
  duelTall: 0.52,
  /** 镜头偏离「两人连线的垂线」多少：竖屏画面窄，斜着看能把两人收进纵深里 */
  skew: { portrait: deg(38), landscape: deg(12) },
  /** 人最多占屏高多少（再近就太挤） */
  maxTall: 0.34,
  /** 跟随的时间常数（秒）：位置、距离、转动 */
  tau: { pos: 0.4, dist: 0.6, az: 0.9 },
  /** 镜头离沙地边至少多远（米） */
  inset: 0.8,
  /** 旁人离镜头比主角近到这个比例以内、又在画面里，就算抢镜 */
  crowd: 0.9,
}
const WIDE_WIN: Record<'portrait' | 'landscape', FitWindow> = {
  portrait: { x: [0.06, 0.94], y: [0.14, 0.6] },
  landscape: { x: [0.07, 0.93], y: [0.24, 0.9] },
}
const SIDE_WIN: Record<'portrait' | 'landscape', FitWindow> = {
  portrait: { x: [0.1, 0.9], y: [0.2, 0.6] },
  landscape: { x: [0.22, 0.78], y: [0.22, 0.86] },
}

function boxAt(x: number, z: number) {
  return new THREE.Box3(
    new THREE.Vector3(x - 0.6, 0, z - 0.6),
    new THREE.Vector3(x + 0.6, 2.1, z + 0.6),
  )
}

function dirOf(az: number, pitch: number) {
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(az) * Math.cos(pitch),
  )
}

/** 旁人 o 是不是挡在镜头和 t 之间（离视线 0.5 米以内） */
function inLine(cam: THREE.Vector3, t: THREE.Vector3, o: THREE.Vector3) {
  const seg = t.clone().sub(cam)
  const k = o.clone().sub(cam).dot(seg) / seg.lengthSq()
  if (k <= 0 || k >= 0.9) return false
  return cam.clone().addScaledVector(seg, k).distanceTo(o) < 0.5
}

interface Shot {
  key: string
  /** 这一镜的主角 */
  ids: string[]
  boxes: THREE.Box3[]
  /** 开场全景 */
  wide?: boolean
  look: THREE.Vector3[]
  others: THREE.Vector3[]
}

/** 这一刻该看谁：出招看攻防两人；轮到谁走就看他和他要打的（或最近的）对手 */
function shotOf(st: Stage, fighters: readonly Battle3DFighter[]): Shot | null {
  const { tl, T } = st
  const standing = (id: string) => (tl.deaths.get(id) ?? Infinity) > T
  const pos = (id: string) => {
    const a = st.anims.get(id)
    return a ? new THREE.Vector3(a.x, 1.1, a.z) : new THREE.Vector3()
  }
  const make = (key: string, ids: string[]): Shot => ({
    key,
    ids,
    boxes: ids.flatMap((id) => {
      const a = st.anims.get(id)
      return a ? [boxAt(a.x, a.z)] : []
    }),
    look: ids.map(pos),
    // 别挡镜头的东西：交锋画面里局外人会被藏起来，立柱藏不了——机位要绕开它
    others: [
      ...fighters.filter((f) => !ids.includes(f.id) && standing(f.id)).map((f) => pos(f.id)),
      ...st.pillars,
    ],
  })
  const att = attackAt(tl, T)
  if (att) {
    const a = st.anims.get(att.id)
    const b = st.anims.get(att.target)
    const far = a && b ? Math.hypot(a.x - b.x, a.z - b.z) > 6 : false
    // 隔得远：先看出手的人，命中前镜头甩到目标（不切，快摇过去）
    if (far) {
      // 交锋画面的机位切进来就定死，所以「看出手的人」和「看目标」得是两镜（key 不同才重新取景）
      const onTarget = T >= att.hit - 0.25
      return make(`r${att.t0}${onTarget ? 't' : 'a'}`, [onTarget ? att.target : att.id])
    }
    return make(`a${att.t0}`, [att.id, att.target])
  }
  // 平时：全场还站着的人（刚倒下 1.5 秒内的也算，镜头不急着甩开）
  const up = fighters.filter((f) => (tl.deaths.get(f.id) ?? Infinity) > T - 1.5).map((f) => f.id)
  if (!up.length) return null
  const all = make('wide', up)
  all.wide = true
  all.others = []
  return all
}

interface Goal {
  target: THREE.Vector3
  dist: number
  az: number
  pitch: number
}
interface CamState {
  key: string
  at: number
  goal: Goal
  cur: Goal | null
  /** 上一镜框的人（没人行动时接着看他们，不拉回全景） */
  lastIds: string[]
  /** 地图视角上次的方位（交锋完切回来还是那个角度） */
  wideAz: number | null
  /** 上一镜是不是交锋画面 */
  duel: boolean
}

const ndc = new THREE.Vector3()

/** 距离定死，只挪目标点，让这组包围盒的屏幕中心落在窗口中心 */
function centerAt(
  cam: THREE.PerspectiveCamera,
  dir: THREE.Vector3,
  list: THREE.Box3[],
  win: FitWindow,
  dist: number,
) {
  const pts = corners(list)
  const all = new THREE.Box3()
  for (const b of list) all.union(b)
  const target = all.getCenter(new THREE.Vector3())
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize()
  const up = new THREE.Vector3().crossVectors(dir, right).normalize()
  const tanV = Math.tan(deg(cam.fov) / 2)
  const tanH = tanV * cam.aspect
  const cx = win.x[0] + win.x[1] - 1
  const cy = 1 - (win.y[0] + win.y[1])
  for (let it = 0; it < 12; it++) {
    cam.position.copy(target).addScaledVector(dir, dist)
    cam.lookAt(target)
    cam.updateMatrixWorld()
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const p of pts) {
      ndc.copy(p).project(cam)
      x0 = Math.min(x0, ndc.x)
      x1 = Math.max(x1, ndc.x)
      y0 = Math.min(y0, ndc.y)
      y1 = Math.max(y1, ndc.y)
    }
    const dx = (x0 + x1) / 2 - cx
    const dy = (y0 + y1) / 2 - cy
    target.addScaledVector(right, dx * dist * tanH).addScaledVector(up, dy * dist * tanV)
    if (Math.abs(dx) < 0.003 && Math.abs(dy) < 0.003) break
  }
  return target
}

/**
 * 侧面跟拍：镜头在场内、一人多高，斜着往下看交手的人。
 * 方位角 = 两人连线的垂线 ± skew（四个候选），挑镜头落在沙地里、没人挡也没人抢镜、离现在方位最近的；
 * 低俯角不行才抬高。距离有下限（人不超过屏高 34%）。
 */
function findSide(
  scratch: THREE.PerspectiveCamera,
  shot: Shot,
  curAz: number,
  portrait: boolean,
  reserve: number,
  reserveB = 0,
): Goal {
  const base = shot.wide ? WIDE_WIN : SIDE_WIN
  const w0 = base[portrait ? 'portrait' : 'landscape']
  // 右边的战报侧栏、下边的字幕条都让出来
  const win: FitWindow = {
    x: [w0.x[0], w0.x[1] - reserve],
    y: [w0.y[0], Math.min(w0.y[1], 1 - reserveB - 0.04)],
  }
  const skew = SIDE.skew[portrait ? 'portrait' : 'landscape']
  const minDist =
    2.1 / (2 * Math.tan(deg(scratch.fov) / 2) * (shot.wide ? SIDE.maxTall : SIDE.duelTall))
  let cands: number[]
  if (shot.wide) {
    // 全场：垂直于大家散开最长的那条轴看（散开的方向横在屏幕上），两侧各一个，略偏一点有纵深
    let cx = 0
    let cz = 0
    for (const p of shot.look) {
      cx += p.x / shot.look.length
      cz += p.z / shot.look.length
    }
    let sxx = 0
    let szz = 0
    let sxz = 0
    for (const p of shot.look) {
      sxx += (p.x - cx) ** 2
      szz += (p.z - cz) ** 2
      sxz += (p.x - cx) * (p.z - cz)
    }
    const axis = 0.5 * Math.atan2(2 * sxz, sxx - szz)
    // axis 是主轴和 +x 的夹角；方位角按 atan2(x, z) 记，主轴方向的方位 = π/2 − axis
    const along = Math.PI / 2 - axis
    cands = [1, -1].flatMap((sg) => [along + sg * (Math.PI / 2), along + sg * (Math.PI / 2 - 0.3)])
  } else if (shot.look.length >= 2) {
    const d = shot.look[1].clone().sub(shot.look[0])
    const axis = Math.atan2(d.x, d.z)
    cands = [1, -1].flatMap((s) => [
      axis + s * (Math.PI / 2 - skew),
      axis + s * (Math.PI / 2 + skew),
    ])
  } else {
    cands = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI].map((o) => curAz + o)
  }
  cands.sort((p, q) => Math.abs(wrap(p - curAz)) - Math.abs(wrap(q - curAz)))
  if (!shot.wide && shot.look.length) {
    // 交锋画面：镜头尽量站在靠墙那一侧往场内看——背景是远处的墙和看台，不是贴脸的一面墙
    const c = new THREE.Vector3()
    for (const p of shot.look) c.addScaledVector(p, 1 / shot.look.length)
    if (Math.hypot(c.x, c.z) > 1.5) {
      const out = (az: number) => Math.sin(az) * c.x + Math.cos(az) * c.z
      cands.sort((p, q) => out(q) - out(p))
    }
  }
  const poseAt = (az: number, pitch: number) => {
    const dir = dirOf(az, pitch)
    let { target, dist } = solve(scratch, dir, shot.boxes, win)
    if (dist < minDist) {
      // 太近：退到下限，目标点改成「人落在窗口正中」的那个
      dist = minDist
      target = centerAt(scratch, dir, shot.boxes, win, dist)
    }
    return { goal: { target, dist, az, pitch }, p: target.clone().addScaledVector(dir, dist) }
  }
  /** 旁人抢镜：比主角离镜头近得多，而且在画面里 */
  const hogged = (g: Goal, p: THREE.Vector3) => {
    scratch.position.copy(p)
    scratch.lookAt(g.target)
    scratch.updateMatrixWorld()
    return shot.others.some((o) => {
      if (p.distanceTo(o) > g.dist * SIDE.crowd) return false
      ndc.copy(o).project(scratch)
      return ndc.z < 1 && Math.abs(ndc.x) < 1.25 && Math.abs(ndc.y) < 1.4
    })
  }
  let fallback: Goal | null = null
  const pitches = shot.wide ? SIDE.widePitches : SIDE.pitches
  for (const strict of [true, false])
    for (const pitch of pitches)
      for (const az of cands) {
        const { goal, p } = poseAt(az, pitch)
        // 镜头要么在场内，要么（全场镜头）在看台上空、高过桅杆
        if (!onSand(p.x, p.z, -SIDE.inset) && !(shot.wide && clearShot(p))) continue
        fallback ??= goal
        if (!strict) return goal
        if (shot.look.some((t) => shot.others.some((o) => inLine(p, t, o)))) continue
        if (hogged(goal, p)) continue
        return goal
      }
  if (fallback) return fallback
  // 怎么都不行：方位不变，用最高的俯角（镜头在看台上空）
  return poseAt(curAz, pitches[pitches.length - 1]).goal
}

function driveCamera(
  cs: CamState,
  st: Stage,
  fighters: readonly Battle3DFighter[],
  cam: THREE.PerspectiveCamera,
  ctl: { target: THREE.Vector3 },
  portrait: boolean,
  reserve: number,
  reserveB = 0,
) {
  let shot = shotOf(st, fighters)
  if (!shot) {
    // 没人行动（回合间隙）：接着看上一镜的人；还没人动过（开场）先看本方亮相
    const ids = cs.lastIds.filter((id) => st.anims.has(id))
    const all = ids.length ? ids : fighters.filter((f) => f.side === 'blue').map((f) => f.id)
    const pos = all.flatMap((id) => {
      const a = st.anims.get(id)
      return a ? [new THREE.Vector3(a.x, 1.1, a.z)] : []
    })
    shot = {
      key: ids.length ? cs.key : 'wide',
      ids,
      boxes: pos.map((p) => boxAt(p.x, p.z)),
      wide: !ids.length,
      look: ids.length ? pos : [],
      others: [],
    }
  } else cs.lastIds = shot.ids
  if (!shot.boxes.length) return
  const fresh = shot.key !== cs.key
  // 交锋画面一镜到底：切进来时定好机位就不再改（不然两人一动镜头就换边）；地图视角才持续跟
  if (fresh || (shot.wide && (st.T - cs.at > 0.1 || st.T < cs.at))) {
    const scratch = cam.clone()
    const home = portrait ? -Math.PI / 2 : Math.atan2(-3, 11)
    const curAz = shot.wide ? (cs.wideAz ?? home) : cs.cur ? cs.goal.az : home
    cs.goal = findSide(scratch, shot, curAz, portrait, reserve, reserveB)
    if (shot.wide) cs.wideAz = cs.goal.az
    cs.key = shot.key
    cs.at = st.T
    if (st.clock)
      (window as { __shot?: unknown }).__shot = {
        key: shot.key,
        ids: shot.ids,
        goal: { ...cs.goal, target: cs.goal.target.toArray() },
      }
  }
  const g = cs.goal
  // 战棋的切法：地图 ↔ 交锋画面、交锋画面之间都是硬切；地图视角自己才慢慢跟
  const cut = fresh && (!shot.wide || cs.duel)
  cs.duel = !shot.wide
  if (!cs.cur || cut || st.dt === 0 || st.dt > 0.5) {
    cs.cur = { target: g.target.clone(), dist: g.dist, az: g.az, pitch: g.pitch }
  } else {
    const c = cs.cur
    const k = (tau: number) => 1 - Math.exp(-st.dt / tau)
    c.target.lerp(g.target, k(SIDE.tau.pos))
    c.dist += (g.dist - c.dist) * k(SIDE.tau.dist)
    c.az += wrap(g.az - c.az) * k(SIDE.tau.az)
    c.pitch += (g.pitch - c.pitch) * k(SIDE.tau.az)
  }
  const c = cs.cur
  ctl.target.copy(c.target)
  cam.position.copy(c.target).addScaledVector(dirOf(c.az, c.pitch), c.dist)
  cam.lookAt(c.target)
  // 还是挡在镜头前面的旁人：压暗到一半（下一帧生效）
  let near = Infinity
  for (const id of shot.ids) {
    const a = st.anims.get(id)
    if (a) near = Math.min(near, Math.hypot(a.x - cam.position.x, a.z - cam.position.z))
  }
  for (const [id, a] of st.anims)
    a.front =
      !shot.ids.includes(id) && Math.hypot(a.x - cam.position.x, a.z - cam.position.z) < near - 1
  for (const [id, a] of st.anims) a.hidden = !shot.wide && !shot.ids.includes(id)
  // 交锋画面里挡人的立柱先不画（机位绕不开的时候兜底）：
  // 比两人都近、落在画面里的；或者夹在两人之间那一段画面里、不比远的那个人更远的
  cam.updateMatrixWorld()
  let far = 0
  let x0 = Infinity
  let x1 = -Infinity
  for (const id of shot.ids) {
    const a = st.anims.get(id)
    if (!a) continue
    far = Math.max(far, Math.hypot(a.x - cam.position.x, a.z - cam.position.z))
    const sx = ndc.set(a.x, 1, a.z).project(cam).x
    x0 = Math.min(x0, sx)
    x1 = Math.max(x1, sx)
  }
  for (let i = 0; i < st.pillars.length; i++) {
    const p = st.pillars[i]
    const d = Math.hypot(p.x - cam.position.x, p.z - cam.position.z)
    const sx = ndc.copy(p).project(cam).x
    st.pillarOff[i] =
      !shot.wide &&
      ndc.z < 1 &&
      ((d < near - 0.3 && Math.abs(sx) < 1.15) || (d < far + 0.3 && sx > x0 - 0.3 && sx < x1 + 0.3))
  }
  if (st.clock) (window as { __pillarOff?: boolean[] }).__pillarOff = st.pillarOff
  // 交锋画面的血条面板：按屏幕上的左右排
  if (!shot.wide && shot.ids.length === 2) {
    cam.updateMatrixWorld()
    const sx = shot.ids.map((id) => {
      const a = st.anims.get(id)
      return a ? ndc.set(a.x, 1, a.z).project(cam).x : 0
    })
    st.duel = sx[0] <= sx[1] ? [shot.ids[0], shot.ids[1]] : [shot.ids[1], shot.ids[0]]
  } else st.duel = null
}

function BattleCam({
  stage,
  fighters,
  portrait,
  reserve,
  reserveB,
}: {
  stage: Stage
  fighters: readonly Battle3DFighter[]
  portrait: boolean
  reserve: number
  reserveB: number
}) {
  const get = useThree((s) => s.get)
  const cs = useMemo<CamState>(
    () => ({
      key: '',
      at: -1,
      goal: { target: new THREE.Vector3(), dist: 10, az: 0, pitch: 1 },
      cur: null,
      lastIds: [],
      wideAz: null,
      duel: false,
    }),
    [],
  )
  useFrame(() => {
    const { camera, controls } = get()
    const ctl = controls as unknown as { target: THREE.Vector3 } | null
    if (!ctl?.target) return
    driveCamera(
      cs,
      stage,
      fighters,
      camera as THREE.PerspectiveCamera,
      ctl,
      portrait,
      reserve,
      reserveB,
    )
  })
  return null
}

// ── 组装 ─────────────────────────────────────────────────────────────

const sameName = (name: string) => name

export function Battle3D({
  fighters,
  events,
  index,
  onIndex,
  playing,
  speed,
  width,
  height,
  mood,
  quality,
  inside,
  portrait,
  clock,
  fluid = true,
  clips = true,
  reserveRight = 0,
  reserveBottom = 0,
  skillLabel = sameName,
}: Props) {
  const [ready, setReady] = useState(clipsReady())
  useEffect(() => {
    if (clips && !ready) loadAllClips().then(() => setReady(true))
  }, [clips, ready])
  const toWorld = useMemo(
    () =>
      (x: number, y: number): [number, number] => [x + 0.5 - width / 2, y + 0.5 - height / 2],
    [width, height],
  )
  // 这一场的地形：开场事件里带着（老回放没有 = 光秃秃的沙地）
  const begin = events[0]
  const terrain = useMemo(
    () => (begin?.type === 'battle-begin' ? (begin.terrain ?? []) : []),
    [begin],
  )
  const stage = useMemo<Stage>(
    () => ({
      tl: emptyTimeline(),
      T: 0,
      wall: null,
      dt: 0,
      anims: new Map(),
      chests: new Map(),
      duel: null,
      platforms: terrain
        .filter((c) => c.kind === 'platform')
        .map((c) => toWorld(c.pos[0], c.pos[1])),
      pillars: terrain
        .filter((c) => c.kind === 'pillar')
        .map((c) => {
          const [x, z] = toWorld(c.pos[0], c.pos[1])
          return new THREE.Vector3(x, 1.1, z)
        }),
      pillarOff: [],
      reported: [0],
      lastProp: 0,
      clock,
      toWorld,
    }),
    [clock, toWorld, terrain],
  )
  const gearOfId = useMemo(
    () => new Map(fighters.map((f) => [f.id, gearOf(f.weapon) as VrmGear])),
    // 武器只在开场定下流派外观（中途换武器不换装）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  // 冲击帧只给重击和击杀，画面里只留交手两人（K4）
  useEffect(() => {
    const att = () => attackAt(stage.tl, stage.T)
    IMPACT_GATE.allow = () => {
      const a = att()
      // 只在时间表的命中时刻放（换上的投枪：出手动作自己的「命中」早于投枪飞到，不算）
      return !!a && (!!a.kill || !!a.heavy) && stage.T >= a.hit - 0.05
    }
    IMPACT_GATE.keep = (id) => {
      const a = att()
      return !a || id === a.id || id === a.target
    }
    MISSILE_GATE.external = true
    return () => {
      MISSILE_GATE.external = false
      IMPACT_GATE.allow = () => true
      IMPACT_GATE.keep = undefined
    }
  }, [stage])
  const camera: [number, number, number] = portrait ? [-14, 12, 0.1] : [-3, 16, 11]
  return (
    <SceneCanvas
      quality={quality}
      anime
      shadowSpan={20}
      fogRange={[70, 240]}
      fov={portrait ? 62 : 45}
      camera={camera}
      target={[0, 0, 0]}
      minDistance={2}
      maxDistance={90}
    >
      <Player
        stage={stage}
        fighters={fighters}
        events={events}
        index={index}
        onIndex={onIndex}
        playing={playing}
        speed={speed}
        gearOfId={gearOfId}
        toWorld={toWorld}
        inside={inside}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
        <circleGeometry args={[160, 48]} />
        <meshBasicMaterial color="#E2CB9E" />
      </mesh>
      <Arena inside={inside} mood={mood / 100} velariumFromAbove={false} grid />
      <Terrain3D cells={terrain} toWorld={toWorld} pillarOff={stage.pillarOff} />
      <PathTiles stage={stage} fighters={fighters} />
      {fighters.map((f) => (
        <Fighter3D
          key={f.id}
          f={f}
          stage={stage}
          gear={gearOfId.get(f.id) ?? 'pugil'}
          fluid={fluid}
          clips={clips && ready}
        />
      ))}
      <AimLine stage={stage} fighters={fighters} />
      <Missiles stage={stage} />
      <LeapRing stage={stage} />
      <GuardSparks stage={stage} />
      <DuelPanels stage={stage} fighters={fighters} />
      <SkillBanner stage={stage} fighters={fighters} label={skillLabel} />
      <BattleCam
        stage={stage}
        fighters={fighters}
        portrait={portrait}
        reserve={reserveRight}
        reserveB={reserveBottom}
      />
    </SceneCanvas>
  )
}
