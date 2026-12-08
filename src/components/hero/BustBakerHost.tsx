// 在屏幕外一张一张拍斗士立绘（见 bake.ts）。整个应用只挂一个，一次只开一块 WebGL 画布。

import { useEffect, useState } from 'react'

import { enableBaking, finishJob, useBakeQueue, type BakeSpec, type Baked } from './bake'
import { HeroStage } from './HeroStage'

const W = 360
const H = 500
/** 存下来的图最高多少像素（裁掉透明边之后） */
const MAX_H = 560

export default function BustBakerHost() {
  useEffect(() => enableBaking(), [])
  const job = useBakeQueue()
  if (!job) return null
  return (
    <div
      aria-hidden
      style={{
        position: 'fixed',
        left: -10000,
        top: 0,
        width: W,
        height: H,
        pointerEvents: 'none',
      }}
    >
      <Job key={job.key} job={job} />
    </div>
  )
}

function Job({ job }: { job: BakeSpec }) {
  // 卡住（模型没加载出来）就放弃这一张，别堵住后面的
  const [, setGiveUp] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setGiveUp(true)
      finishJob(job, null)
    }, 30000)
    return () => window.clearTimeout(t)
  }, [job])
  return (
    <HeroStage
      gear={job.gear}
      team={job.team}
      female={job.female}
      look={{ skin: job.skin, hair: job.hair }}
      still
      dpr={2}
      slot="bake"
      onShot={(canvas, face) => finishJob(job, crop(canvas, face))}
    />
  )
}

/** 裁掉透明边，缩到 MAX_H 高，存成 webp；脸的位置换算成裁过之后的比例 */
function crop(src: HTMLCanvasElement, face: { x: number; y: number }): Baked | null {
  const w = src.width
  const h = src.height
  const tmp = document.createElement('canvas')
  tmp.width = w
  tmp.height = h
  const ctx = tmp.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(src, 0, 0)
  const data = ctx.getImageData(0, 0, w, h).data
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 16) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  const cw = x1 - x0 + 1
  const ch = y1 - y0 + 1
  const k = Math.min(1, MAX_H / ch)
  const out = document.createElement('canvas')
  out.width = Math.round(cw * k)
  out.height = Math.round(ch * k)
  out.getContext('2d')!.drawImage(tmp, x0, y0, cw, ch, 0, 0, out.width, out.height)
  return {
    src: out.toDataURL('image/webp', 0.85),
    x: (face.x * w - x0) / cw,
    y: (face.y * h - y0) / ch,
  }
}
