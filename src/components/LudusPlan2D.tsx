// 角斗士学校的俯视平面图 —— 主界面的中心。
//
// 一张 canvas 叠三层：院落地面 → 沙场 → 六栋设施。
// 建筑素材是在纯黑底上生成的，这里**在浏览器里实时抠掉黑底**（见 keyOut），
// 所以 public/art/ 下面存的一直是原图，不需要预处理，也不用装图像库。
//
// 文字不画在 canvas 上 —— 标牌是叠在上面的 HTML，缩放时才不会糊。

import { useEffect, useMemo, useRef, useState } from 'react'

import { FACILITY_ORDER, type FacilityKey } from '../data/facilities'
import { levelOf, type FacilityLevels } from '../domain/progression'
import { useI18n } from '../hooks/useI18n'

/** 每个槽位在院子里的位置（占画面的比例）与画多大。 */
const PLOT_LAYOUT: Record<FacilityKey | 'vacant', { x: number; y: number; w: number }> = {
  arena: { x: 0.5, y: 0.46, w: 0.3 },
  seating: { x: 0.5, y: 0.17, w: 0.26 },
  training: { x: 0.215, y: 0.33, w: 0.16 },
  infirmary: { x: 0.785, y: 0.33, w: 0.16 },
  kitchen: { x: 0.215, y: 0.65, w: 0.16 },
  smithy: { x: 0.785, y: 0.65, w: 0.16 },
  // 妓院和第七格空地共用同一个位置 —— 建了就是妓院，没建就是空地
  brothel: { x: 0.5, y: 0.73, w: 0.17 },
  vacant: { x: 0.5, y: 0.73, w: 0.17 },
}

/** 素材文件名。未建的一律画空地。 */
const ART: Record<string, string> = {
  ground: '/art/ground.png',
  arena: '/art/arena-l1.png',
  seating: '/art/fac-seating.png',
  training: '/art/fac-training.png',
  infirmary: '/art/fac-infirmary.png',
  smithy: '/art/fac-smithy.png',
  kitchen: '/art/fac-kitchen.png',
  brothel: '/art/fac-vacant.png', // 还没有妓院的图，先借空地
  vacant: '/art/fac-vacant.png',
}

/**
 * 把纯黑底抠成透明。
 *
 * 生图模型不给 alpha 通道，只能给「主体放在纯黑背景上」。
 * 按亮度做**软**抠图：越暗越透明，暗到阈值以下完全透明 ——
 * 硬阈值会在边缘留下锯齿，尤其是铁匠铺那种本身就很暗的屋顶。
 */
function keyOut(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0)

  const data = g.getImageData(0, 0, c.width, c.height)
  const px = data.data
  const CUT = 14 // 这以下算纯背景
  const FADE = 46 // 这以上完全不透明
  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    if (lum <= CUT) {
      px[i + 3] = 0
    } else if (lum < FADE) {
      px[i + 3] = Math.round(((lum - CUT) / (FADE - CUT)) * 255)
    }
  }
  g.putImageData(data, 0, 0)
  return c
}

/**
 * 夜景调色（「夜幕金边」主题）：素材本身是白天的土黄色，整体乘一层夜蓝，
 * 再在每栋建好的房子上点一盏暖色灯、四角压暗，院子就和其余界面是同一个夜晚。
 */
function nightGrade(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  unit: number,
  built: readonly { key: FacilityKey; level: number }[],
) {
  g.save()
  g.globalCompositeOperation = 'multiply'
  g.fillStyle = '#5a6aa8'
  g.fillRect(0, 0, W, H)
  // 灯火：建好的房子才亮
  g.globalCompositeOperation = 'screen'
  for (const b of built) {
    if (b.level <= 0) continue
    const l = PLOT_LAYOUT[b.key]
    const r = unit * l.w * 0.75
    const grad = g.createRadialGradient(W * l.x, H * l.y, 0, W * l.x, H * l.y, r)
    grad.addColorStop(0, 'rgba(255,190,110,.42)')
    grad.addColorStop(0.5, 'rgba(240,150,80,.16)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(W * l.x - r, H * l.y - r, r * 2, r * 2)
  }
  // 四角压暗
  g.globalCompositeOperation = 'source-over'
  const v = g.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.3,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.75,
  )
  v.addColorStop(0, 'rgba(8,12,32,0)')
  v.addColorStop(1, 'rgba(8,12,32,.8)')
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
  g.restore()
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`读不到素材 ${src}`))
    img.src = src
  })
}

export interface PlotInfo {
  key: FacilityKey
  name: string
  level: number
  /** 标牌第二行 —— 这栋房子今天什么状况 */
  status?: string
  /** 状况要不要标红（伤员在床之类） */
  alert?: boolean
  /** 下一级（建造 / 升级）要多少钱、够不够；满级没有 */
  next?: { cost: number; affordable: boolean }
  x: number
  y: number
}

interface Props {
  facilities: FacilityLevels | undefined
  /** 每栋房子的标牌文案，由调用方按当日状态算好 */
  plots: readonly PlotInfo[]
  onPick(key: FacilityKey): void
}

export function LudusPlan2D({ facilities, plots, onPick }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [art, setArt] = useState<Map<string, CanvasImageSource> | null>(null)
  const [failed, setFailed] = useState(false)
  const { t } = useI18n()

  // 素材只抠一次，之后重绘直接用抠好的 canvas
  useEffect(() => {
    let alive = true
    const names = ['ground', ...Object.keys(ART).filter((k) => k !== 'ground')]
    Promise.all(names.map((n) => loadImage(ART[n]).then((img) => [n, img] as const)))
      .then((pairs) => {
        if (!alive) return
        const m = new Map<string, CanvasImageSource>()
        for (const [name, img] of pairs) {
          // 地面是满幅不透明的，不用抠
          m.set(name, name === 'ground' ? img : keyOut(img))
        }
        setArt(m)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  const built = useMemo(() => {
    const out: { key: FacilityKey; artKey: string; level: number }[] = []
    for (const key of FACILITY_ORDER) {
      const lv = levelOf(facilities, key)
      if (key === 'brothel' && lv === 0) continue // 没建的妓院画成空地，见下
      out.push({ key, artKey: lv > 0 ? key : 'vacant', level: lv })
    }
    return out
  }, [facilities])

  useEffect(() => {
    if (!art) return
    const cv = canvasRef.current
    const wrap = wrapRef.current
    if (!cv || !wrap) return

    const draw = () => {
      const W = wrap.clientWidth
      const H = wrap.clientHeight
      if (!W || !H) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = W * dpr
      cv.height = H * dpr
      const g = cv.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)
      g.imageSmoothingQuality = 'high'

      // 地面：按 cover 铺满，保持 16:9 不变形
      const ground = art.get('ground') as HTMLImageElement
      if (ground) {
        const s = Math.max(W / ground.naturalWidth, H / ground.naturalHeight)
        const dw = ground.naturalWidth * s
        const dh = ground.naturalHeight * s
        g.drawImage(ground, (W - dw) / 2, (H - dh) / 2, dw, dh)
      }

      // 建筑：按院子的比例定位，短边决定缩放，窄窗口下不会挤成一团
      const unit = Math.min(W, (H * 16) / 9)
      for (const b of built) {
        const src = art.get(b.artKey)
        if (!src) continue
        const layout = PLOT_LAYOUT[b.key]
        const w = unit * layout.w
        const img = src as HTMLCanvasElement
        const h = w * (img.height / img.width)
        g.drawImage(img, W * layout.x - w / 2, H * layout.y - h / 2, w, h)
      }

      // 沙场压在最上面 —— 它在院子正中，不该被别的房子盖住
      const arena = art.get('arena') as HTMLCanvasElement | undefined
      if (arena) {
        const layout = PLOT_LAYOUT.arena
        const w = unit * layout.w
        const h = w * (arena.height / arena.width)
        g.drawImage(arena, W * layout.x - w / 2, H * layout.y - h / 2, w, h)
      }

      nightGrade(g, W, H, unit, built)
    }

    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [art, built])

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {failed && (
        <div className="absolute inset-0 grid place-items-center text-sm text-ink-500">
          {t('ludus.artFailed')}
        </div>
      )}

      {/* 标牌：HTML 叠在 canvas 上，文字才够锐利 */}
      {plots.map((p) => (
        <button
          key={p.key}
          onClick={() => onPick(p.key)}
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          className="cut group absolute -translate-x-1/2 -translate-y-1/2 border-b-2 border-gold-400/70 bg-night-950/75 px-3 py-1 text-center leading-tight backdrop-blur-[2px] transition [--cut:8px] hover:scale-105 hover:bg-cobalt-700/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-400"
        >
          <div
            className={`text-[14px] font-bold ${
              p.level > 0 ? 'text-parchment-50' : 'text-ink-300'
            }`}
          >
            {p.name}
          </div>
          <span
            className={`num mt-0.5 inline-block px-1 text-[13px] tracking-wider ${
              p.level > 0 ? 'text-gold-400' : 'text-ink-300'
            }`}
          >
            {p.level > 0 ? `L${p.level}` : t('ludus.unbuilt')}
          </span>
          {p.status && (
            <div
              className={`mt-0.5 text-[12px] ${p.alert ? 'text-verm-300' : 'text-parchment-200'}`}
            >
              {p.status}
            </div>
          )}
        </button>
      ))}
    </div>
  )
}
