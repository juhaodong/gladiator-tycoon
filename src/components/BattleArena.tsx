// 沙场。战斗页的主体 —— 地面、网格、小人，全画在一张 canvas 上。
//
// 动画**不需要任何动画帧**：一张站姿图 + canvas 变换就够了。
//   移动   位置补间（ease-out）。瞬移的话你根本看不清是谁动了
//   朝向   水平翻转。素材都是面朝右画的，往左走就镜像
//   呼吸   原地极轻微起伏，让站着不动的人看起来还活着
//   突刺   出手时朝目标推出去再弹回来
//   受击   被打时向后一顿 + 一下泛红
//   倒下   侧倒 + 淡出，留在沙上
//
// 为什么是翻转不是旋转：生成出来的小人是**高视角 3/4**，不是正俯视。
// 正俯视的人只剩一个头顶加两个肩膀，七种武器会长得一模一样，小尺寸下根本认不出。
// 3/4 剪影可读性好得多，代价就是不能 360° 转 —— 转了会头朝下。
//
// 这些状态是纯表现，不进 store、不进 domain，只活在这个组件的 ref 里。

import { useEffect, useMemo, useRef } from 'react'

import { WEAPONS, type WeaponType } from '../data/weapons'
import type { BattleEvent } from '../models/Battle'
import type { FighterMark } from '../hooks/useCombatSession'

const TOKEN_ART: Record<WeaponType, string> = {
  BareHand: '/art/tok-bare.png',
  Single: '/art/tok-single.png',
  Double: '/art/tok-double.png',
  Shield: '/art/tok-shield.png',
  Long: '/art/tok-long.png',
  Spire: '/art/tok-spire.png',
  Arrow: '/art/tok-arrow.png',
}

const SIDE_COLOR = { blue: '#5b7fbf', red: '#a13a30' } as const

/** 动画时长，毫秒。压得比较短 —— 回放本身已经有节奏了。 */
const T = {
  move: 300,
  lunge: 260,
  recoil: 240,
  death: 700,
  bobPeriod: 2400,
} as const

interface Anim {
  /** 当前显示位置（格坐标，可为小数） */
  x: number
  y: number
  /** 补间起点 */
  fromX: number
  fromY: number
  moveAt: number
  /** 上一次看到的目标格 —— 用来判断「位置变了没」 */
  lastX: number
  lastY: number
  /** 面朝：1 = 右，-1 = 左。补间用 face → faceTarget */
  face: number
  faceTarget: number
  lungeAt: number
  lungeDx: number
  lungeDy: number
  recoilAt: number
  recoilDx: number
  recoilDy: number
  deathAt: number
  /** 呼吸相位，免得所有人同步起伏 */
  phase: number
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
/** 0→1→0 */
const pulse = (t: number) => (t < 0 || t > 1 ? 0 : Math.sin(t * Math.PI))

function weaponTypeOf(name: string): WeaponType {
  return WEAPONS.find((w) => w.name === name)?.type ?? 'BareHand'
}

/**
 * 抠掉纯黑底，**并裁到内容的外接框**。
 *
 * 裁剪是必须的：七张小人是分别生成的，主体在画面里的大小和位置各不相同
 * （有的占 40%，有的占 35%，都不居中）。不裁的话棋盘上的人会一个大一个小。
 */
function keyAndCrop(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const src = document.createElement('canvas')
  src.width = w
  src.height = h
  const sg = src.getContext('2d')!
  sg.drawImage(img, 0, 0)

  const data = sg.getImageData(0, 0, w, h)
  const px = data.data
  const CUT = 16
  const FADE = 52
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
      if (lum <= CUT) {
        px[i + 3] = 0
        continue
      }
      if (lum < FADE) px[i + 3] = Math.round(((lum - CUT) / (FADE - CUT)) * 255)
      // 只有明显不透明的像素才算「内容」，免得噪点把外接框撑大
      if (px[i + 3] > 40) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  sg.putImageData(data, 0, 0)

  if (maxX < 0) return src // 整张都是黑的，原样返回

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04)
  const cx = Math.max(0, minX - pad)
  const cy = Math.max(0, minY - pad)
  const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2)
  const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2)

  const out = document.createElement('canvas')
  out.width = cw
  out.height = ch
  out.getContext('2d')!.drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch)
  return out
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = () => rej(new Error(src))
    i.src = src
  })
}

interface Props {
  fighters: readonly FighterMark[]
  /** 已播到的事件 —— 用来触发突刺 / 受击 / 倒下 */
  events: readonly BattleEvent[]
  width: number
  height: number
  /** 正在行动的人，脚下加一圈光 */
  activeId?: string
}

export function BattleArena({ fighters, events, width, height, activeId }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const artRef = useRef<Map<string, CanvasImageSource>>(new Map())
  const animRef = useRef<Map<string, Anim>>(new Map())
  const seenRef = useRef(0)
  // 绘制循环跑在 rAF 里，读的必须是「最新」的 props —— 所以镜到 ref。
  // 写 ref 要放在 effect 里，渲染期写是非法的。
  const fightersRef = useRef(fighters)
  const activeRef = useRef(activeId)
  useEffect(() => {
    fightersRef.current = fighters
  }, [fighters])
  useEffect(() => {
    activeRef.current = activeId
  }, [activeId])

  useEffect(() => {
    let alive = true
    void load('/art/arena-l1.png').then((img) => {
      if (alive) artRef.current.set('floor', img)
    })
    for (const [type, src] of Object.entries(TOKEN_ART)) {
      void load(src)
        .then((img) => {
          if (alive) artRef.current.set(type, keyAndCrop(img))
        })
        // 某个小人还没生成不该让整场战斗黑屏 —— 退化成圆点
        .catch(() => {})
    }
    return () => {
      alive = false
    }
  }, [])

  const animOf = useMemo(
    () =>
      (f: FighterMark): Anim => {
        let a = animRef.current.get(f.id)
        if (!a) {
          let h = 0
          for (let i = 0; i < f.id.length; i++) h = (h * 31 + f.id.charCodeAt(i)) >>> 0
          const face = f.side === 'blue' ? 1 : -1
          a = {
            x: f.pos[0],
            y: f.pos[1],
            fromX: f.pos[0],
            fromY: f.pos[1],
            moveAt: -1e9,
            lastX: f.pos[0],
            lastY: f.pos[1],
            face,
            faceTarget: face,
            lungeAt: -1e9,
            lungeDx: 0,
            lungeDy: 0,
            recoilAt: -1e9,
            recoilDx: 0,
            recoilDy: 0,
            deathAt: -1e9,
            phase: (h % 1000) / 1000,
          }
          animRef.current.set(f.id, a)
        }
        return a
      },
    [],
  )

  // 位置变了 → 起一次补间。从「当前显示位置」起补，连着走两步才不会跳。
  useEffect(() => {
    const now = performance.now()
    for (const f of fighters) {
      const a = animOf(f)
      if (a.lastX === f.pos[0] && a.lastY === f.pos[1]) continue
      const dx = f.pos[0] - a.x
      a.fromX = a.x
      a.fromY = a.y
      a.moveAt = now
      a.lastX = f.pos[0]
      a.lastY = f.pos[1]
      if (Math.abs(dx) > 0.01) a.faceTarget = dx > 0 ? 1 : -1
    }
  }, [fighters, animOf])

  // 新事件 → 一次性动作
  useEffect(() => {
    // 回放被重置（事件变少）→ 动画状态一起清掉
    if (events.length < seenRef.current) {
      seenRef.current = 0
      animRef.current.clear()
      return
    }
    const now = performance.now()
    const posOf = (id: string) => fightersRef.current.find((f) => f.id === id)?.pos

    for (let i = seenRef.current; i < events.length; i++) {
      const e = events[i]

      if (e.type === 'attack-attempt') {
        const from = posOf(e.attackerId)
        const to = posOf(e.targetId)
        const f = fightersRef.current.find((x) => x.id === e.attackerId)
        if (!from || !to || !f) continue
        const a = animOf(f)
        const dx = to[0] - from[0]
        const dy = to[1] - from[1]
        const len = Math.hypot(dx, dy) || 1
        a.lungeAt = now
        a.lungeDx = dx / len
        a.lungeDy = dy / len
        if (Math.abs(dx) > 0.01) a.faceTarget = dx > 0 ? 1 : -1
      } else if (e.type === 'damage') {
        const from = posOf(e.attackerId)
        const to = posOf(e.targetId)
        const f = fightersRef.current.find((x) => x.id === e.targetId)
        if (!from || !to || !f) continue
        const a = animOf(f)
        const dx = to[0] - from[0]
        const dy = to[1] - from[1]
        const len = Math.hypot(dx, dy) || 1
        a.recoilAt = now
        a.recoilDx = dx / len
        a.recoilDy = dy / len
      } else if (e.type === 'death') {
        const f = fightersRef.current.find((x) => x.id === e.fighterId)
        if (f) animOf(f).deathAt = now
      }
    }
    seenRef.current = events.length
  }, [events, animOf])

  // 绘制循环
  useEffect(() => {
    let raf = 0

    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cv = canvasRef.current
      const wrap = wrapRef.current
      if (!cv || !wrap) return
      const W = wrap.clientWidth
      const H = wrap.clientHeight
      if (!W || !H) return

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr)
        cv.height = Math.round(H * dpr)
      }
      const g = cv.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)

      // 格子保持正方形，整块居中
      const cell = Math.min(W / width, H / height)
      const gw = cell * width
      const gh = cell * height
      const ox = (W - gw) / 2
      const oy = (H - gh) / 2

      // 地面
      const floor = artRef.current.get('floor') as HTMLImageElement | undefined
      if (floor) {
        g.save()
        g.beginPath()
        g.rect(ox, oy, gw, gh)
        g.clip()
        const s = Math.max(gw / floor.naturalWidth, gh / floor.naturalHeight)
        const dw = floor.naturalWidth * s
        const dh = floor.naturalHeight * s
        g.drawImage(floor, ox + (gw - dw) / 2, oy + (gh - dh) / 2, dw, dh)
        g.restore()
      } else {
        g.fillStyle = '#4d3a23'
        g.fillRect(ox, oy, gw, gh)
      }

      // 网格
      g.strokeStyle = 'rgba(0,0,0,.13)'
      g.lineWidth = 1
      for (let c = 1; c < width; c++) {
        g.beginPath()
        g.moveTo(Math.round(ox + c * cell) + 0.5, oy)
        g.lineTo(Math.round(ox + c * cell) + 0.5, oy + gh)
        g.stroke()
      }
      for (let r = 1; r < height; r++) {
        g.beginPath()
        g.moveTo(ox, Math.round(oy + r * cell) + 0.5)
        g.lineTo(ox + gw, Math.round(oy + r * cell) + 0.5)
        g.stroke()
      }
      g.strokeStyle = 'rgba(192,138,62,.42)'
      g.lineWidth = 2
      g.strokeRect(ox, oy, gw, gh)

      const now = performance.now()
      // 死人先画，活人压在上面；同为活人时靠下的后画
      const order = [...fightersRef.current].sort(
        (a, b) => Number(a.alive) - Number(b.alive) || a.pos[1] - b.pos[1],
      )

      for (const f of order) {
        const a = animOf(f)

        // 位置
        const mt = (now - a.moveAt) / T.move
        if (mt < 1) {
          const k = easeOut(Math.max(0, mt))
          a.x = a.fromX + (f.pos[0] - a.fromX) * k
          a.y = a.fromY + (f.pos[1] - a.fromY) * k
        } else {
          a.x = f.pos[0]
          a.y = f.pos[1]
        }

        // 朝向：往目标方向缓慢逼近，翻转不生硬
        a.face += (a.faceTarget - a.face) * 0.18

        const bob = f.alive ? Math.sin((now / T.bobPeriod + a.phase) * Math.PI * 2) * 0.035 : 0
        const lu = pulse((now - a.lungeAt) / T.lunge)
        const re = pulse((now - a.recoilAt) / T.recoil)

        const cx = ox + (a.x + 0.5 + a.lungeDx * lu * 0.3 + a.recoilDx * re * 0.16) * cell
        const cy = oy + (a.y + 0.5 + a.lungeDy * lu * 0.3 + a.recoilDy * re * 0.16 + bob) * cell

        const dt = a.deathAt > -1e8 ? Math.min(1, (now - a.deathAt) / T.death) : 0
        const dead = !f.alive
        const alpha = dead ? 0.4 + (1 - dt) * 0.6 : 1
        const tilt = dead ? easeOut(dt) * 1.15 : 0
        const scale = dead ? 1 - easeOut(dt) * 0.14 : 1

        const r = cell * 0.34

        // 影子
        g.globalAlpha = alpha * 0.42
        g.fillStyle = '#000'
        g.beginPath()
        g.ellipse(cx, cy + r * 0.72, r * 1.0, r * 0.4, 0, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = 1

        // 行动中的人加一圈光（画在脚下，别盖住小人）
        if (f.id === activeRef.current && f.alive) {
          const gl = g.createRadialGradient(cx, cy + r * 0.4, r * 0.2, cx, cy + r * 0.4, r * 2.1)
          gl.addColorStop(0, 'rgba(192,138,62,.34)')
          gl.addColorStop(1, 'rgba(192,138,62,0)')
          g.fillStyle = gl
          g.beginPath()
          g.arc(cx, cy + r * 0.4, r * 2.1, 0, Math.PI * 2)
          g.fill()
        }

        // 血环，画在脚下的地上
        if (f.alive) {
          const ratio = f.maxHp > 0 ? Math.max(0, Math.min(1, f.hp / f.maxHp)) : 0
          g.lineWidth = Math.max(2, r * 0.22)
          g.strokeStyle = 'rgba(0,0,0,.5)'
          g.beginPath()
          g.ellipse(cx, cy + r * 0.72, r * 1.02, r * 0.42, 0, 0, Math.PI * 2)
          g.stroke()
          g.strokeStyle = SIDE_COLOR[f.side]
          g.beginPath()
          g.ellipse(
            cx,
            cy + r * 0.72,
            r * 1.02,
            r * 0.42,
            0,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * ratio,
          )
          g.stroke()
        }

        // 小人。素材面朝右，往左就镜像。
        const tok = artRef.current.get(weaponTypeOf(f.weaponName)) as HTMLCanvasElement | undefined
        g.save()
        g.globalAlpha = alpha
        g.translate(cx, cy)
        if (tilt) g.rotate(tilt)
        g.scale((a.face < 0 ? -1 : 1) * scale, scale)
        if (tok) {
          // 按高度定尺寸并保持宽高比，但**宽度也要封顶** ——
          // 弓箭手和长枪手横向比拳斗士宽得多，只卡高度的话人会伸到场外去。
          let th = cell * 1.35
          let tw = th * (tok.width / tok.height)
          const maxW = cell * 1.7
          if (tw > maxW) {
            th *= maxW / tw
            tw = maxW
          }
          g.drawImage(tok, -tw / 2, -th * 0.62, tw, th)
        } else {
          g.fillStyle = SIDE_COLOR[f.side]
          g.beginPath()
          g.arc(0, 0, r, 0, Math.PI * 2)
          g.fill()
        }
        g.restore()
        g.globalAlpha = 1

        // 挨打的一瞬泛红
        if (re > 0.02 && f.alive) {
          g.globalAlpha = re * 0.45
          g.fillStyle = '#c4574a'
          g.beginPath()
          g.ellipse(cx, cy - r * 0.1, r * 1.0, r * 1.25, 0, 0, Math.PI * 2)
          g.fill()
          g.globalAlpha = 1
        }

        // 名字压在脚下
        if (f.alive) {
          const fs = Math.max(9, cell * 0.19)
          g.font = `${fs}px "Noto Serif SC", serif`
          g.textAlign = 'center'
          g.fillStyle = 'rgba(0,0,0,.9)'
          g.fillText(f.name, cx + 1, cy + r * 1.85 + 1)
          g.fillStyle = f.side === 'blue' ? '#a9c3ee' : '#e8a79d'
          g.fillText(f.name, cx, cy + r * 1.85)
        }
      }
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [width, height, animOf])

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  )
}
