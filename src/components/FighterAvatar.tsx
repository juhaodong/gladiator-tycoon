// 程序化斗士头像 —— 纯 SVG，无位图资源。
// 形状/配色全部来自 domain/avatar/portrait.ts 的 descriptor：同一个斗士永远是同一张脸。

import { useMemo } from 'react'

import { portraitOf, type Portrait } from '../domain/avatar/portrait'
import { useI18n } from '../hooks/useI18n'
import type { Fighter } from '../models/Fighter'

interface Props {
  /** 传 fighter 自动派生描述；战斗中用 FighterMark 时直接传算好的 portrait */
  fighter?: Fighter
  portrait?: Portrait
  /** 无障碍/hover 标签；传 fighter 时可省略 */
  label?: string
  /** 像素边长 */
  size?: number
  /** 圆形（列表/状态卡）还是方形（网格棋子） */
  shape?: 'circle' | 'square'
  /** 阵亡 —— 灰掉并盖一个 ✕ */
  dead?: boolean
  className?: string
  title?: string
}

export function FighterAvatar({
  fighter,
  portrait,
  label,
  size = 48,
  shape = 'circle',
  dead = false,
  className = '',
  title,
}: Props) {
  const p = useMemo(() => portrait ?? (fighter ? portraitOf(fighter) : null), [portrait, fighter])
  const i18n = useI18n()
  if (!p) return null
  const name = label ?? (fighter ? i18n.fullName(fighter) : i18n.t('fighter.fallbackName'))
  const radius = shape === 'circle' ? '9999px' : '4px'

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`${className} ${dead ? 'opacity-45 grayscale' : ''}`}
      style={{
        borderRadius: radius,
        background: p.bg,
        boxShadow: `inset 0 0 0 1.5px ${p.ring}`,
        flex: '0 0 auto',
      }}
      role="img"
      aria-label={title ?? name}
    >
      {title && <title>{title}</title>}
      <PortraitBody p={p} />
      {dead && (
        <path
          d="M16 16 L48 48 M48 16 L16 48"
          stroke="#1c1917"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.75"
        />
      )}
    </svg>
  )
}

function PortraitBody({ p }: { p: Portrait }) {
  const headRx = 15 * p.jaw
  const headCx = 32
  const headCy = 29
  const headRy = 18
  const eyeY = 29
  const browY = eyeY - 5.5 + p.brow * 2
  const shadow = shade(p.skin, -0.18)

  return (
    <>
      {/* 背景光晕 */}
      <defs>
        <radialGradient id={`bg-${p.ring.slice(1)}`} cx="50%" cy="28%" r="75%">
          <stop offset="0%" stopColor={p.ring} stopOpacity="0.35" />
          <stop offset="100%" stopColor={p.ring} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#bg-${p.ring.slice(1)})`} />

      {/* 后层长发 */}
      {(p.hairStyle === 'long' || p.hairStyle === 'braids') && (
        <path
          d={`M${headCx - headRx - 2} ${headCy - 4} q-1 22 4 30 h${headRx * 2 - 4} q5 -8 4 -30 z`}
          fill={p.hair}
        />
      )}

      {/* 肩 / 披风 */}
      <path d="M4 64 q6 -16 28 -16 q22 0 28 16 z" fill={p.cloth} />
      <path d="M26 44 h12 v8 q-6 3 -12 0 z" fill={shadow} />

      {/* 脖子 */}
      <rect x={headCx - 5} y={headCy + 11} width="10" height="9" fill={shadow} rx="3" />

      {/* 脸 */}
      <ellipse cx={headCx} cy={headCy} rx={headRx} ry={headRy} fill={p.skin} />
      {/* 侧脸阴影 */}
      <path
        d={`M${headCx + headRx - 4} ${headCy - 12} q5 12 -1 22 q7 -8 5 -20 z`}
        fill={shadow}
        opacity="0.5"
      />

      {/* 耳朵 */}
      <ellipse cx={headCx - headRx} cy={headCy + 2} rx="2.2" ry="3.4" fill={p.skin} />
      <ellipse cx={headCx + headRx} cy={headCy + 2} rx="2.2" ry="3.4" fill={p.skin} />
      {p.earring && <circle cx={headCx + headRx} cy={headCy + 6} r="1.6" fill="#c08a3e" />}

      <Hair p={p} cx={headCx} cy={headCy} rx={headRx} ry={headRy} />

      {/* 眉 */}
      <g stroke={p.hair} strokeWidth="2" strokeLinecap="round">
        <line
          x1={headCx - 10}
          y1={browY - p.brow * 2}
          x2={headCx - 3.5}
          y2={browY + p.brow * 2 + 1}
        />
        <line
          x1={headCx + 10}
          y1={browY - p.brow * 2}
          x2={headCx + 3.5}
          y2={browY + p.brow * 2 + 1}
        />
      </g>

      <Eyes shape={p.eyes} cx={headCx} y={eyeY} />

      {/* 鼻 */}
      <path
        d={`M${headCx} ${eyeY + 1} q-1.5 5 0.5 6.5`}
        stroke={shadow}
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />

      {/* 嘴 */}
      <path
        d={`M${headCx - 4} ${headCy + 11} q4 ${p.eyes === 'fierce' ? -2 : 2.5} 8 0`}
        stroke={shade(p.skin, -0.42)}
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />

      <Beard p={p} cx={headCx} cy={headCy} rx={headRx} ry={headRy} />

      {p.scar && (
        <path
          d={`M${headCx + 5} ${headCy - 11} l4 14`}
          stroke="#9c4b3f"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.85"
        />
      )}

      <Headgear p={p} cx={headCx} cy={headCy} rx={headRx} ry={headRy} />
    </>
  )
}

function Eyes({ shape, cx, y }: { shape: Portrait['eyes']; cx: number; y: number }) {
  const dx = 6.5
  const white = '#f4efe4'
  const iris = '#2c2118'
  if (shape === 'narrow') {
    return (
      <g stroke={iris} strokeWidth="2.2" strokeLinecap="round">
        <line x1={cx - dx - 3} y1={y} x2={cx - dx + 3} y2={y} />
        <line x1={cx + dx - 3} y1={y} x2={cx + dx + 3} y2={y} />
      </g>
    )
  }
  const ry = shape === 'wide' ? 3.2 : shape === 'fierce' ? 2.2 : 2.6
  const rx = shape === 'wide' ? 3.4 : 3.6
  return (
    <g>
      <ellipse cx={cx - dx} cy={y} rx={rx} ry={ry} fill={white} />
      <ellipse cx={cx + dx} cy={y} rx={rx} ry={ry} fill={white} />
      <circle cx={cx - dx} cy={y} r={shape === 'fierce' ? 1.5 : 1.8} fill={iris} />
      <circle cx={cx + dx} cy={y} r={shape === 'fierce' ? 1.5 : 1.8} fill={iris} />
    </g>
  )
}

function Hair({
  p,
  cx,
  cy,
  rx,
  ry,
}: {
  p: Portrait
  cx: number
  cy: number
  rx: number
  ry: number
}) {
  const top = cy - ry
  switch (p.hairStyle) {
    case 'bald':
      return null
    case 'mohawk':
      return (
        <g fill={p.hair}>
          <path d={`M${cx - 3} ${top + 1} q3 -10 6 0 q-3 3 -6 0 z`} />
          <path d={`M${cx - rx + 2} ${cy - 8} q4 -6 ${rx * 2 - 4} 0 q-6 -3 -${rx * 2 - 4} 0 z`} />
        </g>
      )
    case 'bun':
      return (
        <g fill={p.hair}>
          <path
            d={`M${cx - rx} ${cy - 3} q0 -${ry + 2} ${rx} -${ry + 2} q${rx} 0 ${rx} ${ry + 2} q-4 -7 -${rx} -7 q-${rx} 0 -${rx} 7 z`}
          />
          <circle cx={cx} cy={top - 2} r="4.5" />
          <rect x={cx - 6} y={top - 4} width="12" height="2" fill="#c08a3e" rx="1" />
        </g>
      )
    case 'braids':
      return (
        <g fill={p.hair}>
          <path
            d={`M${cx - rx} ${cy - 2} q0 -${ry + 3} ${rx} -${ry + 3} q${rx} 0 ${rx} ${ry + 3} q-5 -8 -${rx} -8 q-${rx} 0 -${rx} 8 z`}
          />
          <rect x={cx - rx - 1} y={cy - 2} width="4" height="16" rx="2" />
          <rect x={cx + rx - 3} y={cy - 2} width="4" height="16" rx="2" />
        </g>
      )
    case 'long':
      return (
        <path
          fill={p.hair}
          d={`M${cx - rx - 1} ${cy + 2} q-1 -${ry + 6} ${rx + 1} -${ry + 6} q${rx + 1} 0 ${rx + 1} ${ry + 6} q-4 -10 -${rx + 1} -10 q-${rx + 1} 0 -${rx + 1} 10 z`}
        />
      )
    case 'short':
    default:
      return (
        <path
          fill={p.hair}
          d={`M${cx - rx} ${cy - 4} q0 -${ry + 2} ${rx} -${ry + 2} q${rx} 0 ${rx} ${ry + 2} q-3 -8 -${rx} -8 q-${rx} 0 -${rx} 8 z`}
        />
      )
  }
}

function Beard({
  p,
  cx,
  cy,
  rx,
  ry,
}: {
  p: Portrait
  cx: number
  cy: number
  rx: number
  ry: number
}) {
  const chin = cy + ry
  switch (p.beard) {
    case 'full':
      return (
        <path
          fill={p.hair}
          d={`M${cx - rx + 1} ${cy + 3} q2 ${ry} ${rx - 1} ${ry - 2} q${rx - 1} 2 ${rx - 1} -${ry - 3} q-4 8 -${rx - 1} 8 q-${rx - 1} 0 -${rx - 1} -8 z`}
          opacity="0.95"
        />
      )
    case 'goatee':
      return <path fill={p.hair} d={`M${cx - 4} ${chin - 7} q4 8 8 0 q-1 8 -4 8 q-3 0 -4 -8 z`} />
    case 'stubble':
      return (
        <path
          fill={p.hair}
          opacity="0.28"
          d={`M${cx - rx + 2} ${cy + 5} q3 ${ry - 2} ${rx - 2} ${ry - 4} q${rx - 2} 2 ${rx - 2} -${ry - 4} q-4 7 -${rx - 2} 7 q-${rx - 2} 0 -${rx - 2} -7 z`}
        />
      )
    default:
      return null
  }
}

function Headgear({
  p,
  cx,
  cy,
  rx,
  ry,
}: {
  p: Portrait
  cx: number
  cy: number
  rx: number
  ry: number
}) {
  const top = cy - ry
  const bronze = '#b0873c'
  const bronzeDark = '#7a5a22'
  switch (p.headgear) {
    case 'roman':
      return (
        <g>
          {/* 盔顶 */}
          <path
            d={`M${cx - rx - 1} ${cy - 2} q0 -${ry + 5} ${rx + 1} -${ry + 5} q${rx + 1} 0 ${rx + 1} ${ry + 5} q-2 -6 -2 -10 q0 -7 -${rx - 1} -7 q-${rx - 1} 0 -${rx - 1} 7 q0 4 -2 10 z`}
            fill={bronze}
          />
          <path
            d={`M${cx - rx + 3} ${cy - ry + 2} q${rx - 3} -7 ${rx * 2 - 6} 0`}
            stroke="#e0b25c"
            strokeWidth="1.6"
            fill="none"
          />
          {/* 鼻梁护条 */}
          <rect x={cx - 1.6} y={cy - ry + 1} width="3.2" height="10" rx="1.4" fill={bronze} />
          {/* 面颊护片 */}
          <path d={`M${cx - rx - 1} ${cy - 5} q-1 12 3 16 q3 -9 1 -16 z`} fill={bronzeDark} />
          <path d={`M${cx + rx + 1} ${cy - 5} q1 12 -3 16 q-3 -9 -1 -16 z`} fill={bronzeDark} />
        </g>
      )
    case 'crested':
      return (
        <g>
          <path
            d={`M${cx - rx - 1} ${cy - 5} q0 -${ry + 4} ${rx + 1} -${ry + 4} q${rx + 1} 0 ${rx + 1} ${ry + 4} q-3 -4 -3 -8 q0 -7 -${rx - 2} -7 q-${rx - 2} 0 -${rx - 2} 7 q0 4 -3 8 z`}
            fill={bronze}
          />
          <path d={`M${cx - 8} ${top - 3} q8 -9 16 0 q-8 -4 -16 0 z`} fill="#8a1c1c" />
          <rect x={cx - 9} y={top - 4} width="18" height="3" rx="1.5" fill="#8a1c1c" />
        </g>
      )
    case 'hood':
      return (
        <path
          d={`M${cx - rx - 3} ${cy + 10} q-3 -${ry + 12} ${rx + 3} -${ry + 12} q${rx + 3} 0 ${rx + 3} ${ry + 12} q-4 -6 -6 -10 q-2 -8 -${rx - 3} -8 q-${rx - 3} 0 -${rx - 3} 8 q-2 4 -6 10 z`}
          fill={shade(p.cloth, -0.15)}
        />
      )
    case 'circlet':
      return (
        <g>
          <rect
            x={cx - rx + 1}
            y={cy - ry + 4}
            width={rx * 2 - 2}
            height="3"
            rx="1.5"
            fill={bronze}
          />
          <circle cx={cx} cy={cy - ry + 5.5} r="2.4" fill="#e0b25c" />
        </g>
      )
    case 'horned':
      return (
        <g>
          {/* 皮盔箍 */}
          <path
            d={`M${cx - rx} ${cy - ry + 8} q${rx} -9 ${rx * 2} 0 q-${rx} -5 -${rx * 2} 0 z`}
            fill="#4a3b2c"
          />
          {/* 弯角 */}
          <path
            d={`M${cx - rx + 3} ${cy - ry + 7} q-10 0 -13 -10 q-1 -3 2 -2 q7 3 13 8 z`}
            fill="#ded3ba"
          />
          <path
            d={`M${cx + rx - 3} ${cy - ry + 7} q10 0 13 -10 q1 -3 -2 -2 q-7 3 -13 8 z`}
            fill="#ded3ba"
          />
        </g>
      )
    case 'turban':
      return (
        <g>
          <path
            d={`M${cx - rx - 1} ${cy - 6} q0 -${ry + 5} ${rx + 1} -${ry + 5} q${rx + 1} 0 ${rx + 1} ${ry + 5} q-6 -6 -${rx + 1} -6 q-${rx + 1} 0 -${rx + 1} 6 z`}
            fill={p.cloth}
          />
          <path
            d={`M${cx - rx - 1} ${cy - 6} q${rx} 5 ${rx * 2 + 2} 0`}
            stroke={shade(p.cloth, -0.25)}
            strokeWidth="2"
            fill="none"
          />
        </g>
      )
    case 'mask':
      return (
        <g>
          <path
            d={`M${cx - rx + 1} ${cy + 2} q${rx - 1} 4 ${rx * 2 - 2} 0 q-2 12 -${rx - 1} 12 q-${rx - 1} 0 -${rx - 1} -12 z`}
            fill="#57534e"
          />
          <path
            d={`M${cx - 6} ${cy + 9} q6 3 12 0`}
            stroke="#1c1917"
            strokeWidth="1.4"
            fill="none"
          />
        </g>
      )
    default:
      return null
  }
}

/** 简易明暗调整（十六进制），给脸部阴影 / 布料折光用 */
function shade(hex: string, amount: number): string {
  const m = hex.replace('#', '')
  const num = parseInt(m.length === 3 ? m.replace(/(.)/g, '$1$1') : m, 16)
  const r = (num >> 16) & 0xff
  const g = (num >> 8) & 0xff
  const b = num & 0xff
  const adj = (c: number) =>
    Math.max(0, Math.min(255, Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount))))
  return `#${((adj(r) << 16) | (adj(g) << 8) | adj(b)).toString(16).padStart(6, '0')}`
}
