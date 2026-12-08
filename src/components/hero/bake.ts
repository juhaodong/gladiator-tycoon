// 每个斗士自己的立绘：按「流派 + 性别 + 肤色 + 发色 + 队色」在浏览器里用 3D 拍一张，存进 localStorage。
// 拍好之前（以及没有 WebGL 时）用 public/portraits/ 里按流派拍的通用图顶着。
//
// 这里只管排队和缓存，不引 three.js；真正拍照的是 BustBakerHost（懒加载）。

import { useSyncExternalStore } from 'react'

import type { WeaponType } from '../../data/weapons'
import type { Portrait } from '../../domain/avatar/portrait'
import type { Gender } from '../../models/Fighter'
import { skinTint } from './look'
import { gearOfWeapon, portraitUrl } from './portrait'

/** 拍法变了（机位、光、姿势）就加一，旧缓存自然作废 */
const VERSION = 2
const PREFIX = 'gt.bust.'

export interface BakeSpec {
  key: string
  gear: ReturnType<typeof gearOfWeapon>
  female: boolean
  skin: string
  hair: string
  team: 'blue' | 'red'
}

export interface PortraitSubject {
  weapon: WeaponType
  gender?: Gender
  portrait?: Portrait
}

export function bakeSpecOf(s: PortraitSubject, team: 'blue' | 'red'): BakeSpec | undefined {
  if (!s.gender || !s.portrait) return undefined
  const gear = gearOfWeapon(s.weapon)
  const female = s.gender === '她'
  const skin = skinTint(s.portrait.skin)
  const hair = s.portrait.hair
  const key = `${PREFIX}${VERSION}|${gear}|${female ? 'f' : 'm'}|${skin}|${hair}|${team}`
  return { key, gear, female, skin, hair, team }
}

/** 拍好的一张：图 + 脸在图里的位置（占宽高的比例，裁半身时对准它） */
export interface Baked {
  src: string
  x: number
  y: number
}

const mem = new Map<string, Baked>()
const queue: BakeSpec[] = []
const queued = new Set<string>()
const listeners = new Set<() => void>()
let enabled = false
let version = 0

function emit() {
  version++
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

function stored(key: string): Baked | undefined {
  const hit = mem.get(key)
  if (hit) return hit
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return undefined
    const v = JSON.parse(raw) as Baked
    mem.set(key, v)
    return v
  } catch {
    return undefined
  }
}

/** 拍照的宿主挂上之后才开始排队（没有 WebGL 的机器一直用通用图） */
export function enableBaking() {
  enabled = true
  emit()
}

export function request(spec: BakeSpec) {
  if (!enabled || stored(spec.key) || queued.has(spec.key)) return
  queued.add(spec.key)
  queue.push(spec)
  // 推迟通知：渲染途中改别的组件的订阅会被 React 警告
  queueMicrotask(emit)
}

export function nextJob(): BakeSpec | undefined {
  return queue[0]
}

export function finishJob(spec: BakeSpec, baked: Baked | null) {
  if (queue[0]?.key !== spec.key) return
  queue.shift()
  if (baked) {
    const json = JSON.stringify(baked)
    mem.set(spec.key, baked)
    try {
      localStorage.setItem(spec.key, json)
    } catch {
      // 存满了：清掉所有旧立绘再存一次（缓存而已，丢了会重拍）
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i)
          if (k?.startsWith(PREFIX)) localStorage.removeItem(k)
        }
        localStorage.setItem(spec.key, json)
      } catch {
        /* 还存不下就只放内存 */
      }
    }
  }
  emit()
}

export function useBakeQueue(): BakeSpec | undefined {
  useSyncExternalStore(subscribe, () => version)
  return nextJob()
}

/**
 * 这个人的立绘图地址：拍好了就是他自己的，否则是流派通用图（同时排队去拍）。
 * face 是拍好的图里脸的位置（通用图不给，裁切时按流派查表）。
 */
export function usePortrait(
  s: PortraitSubject,
  team: 'blue' | 'red' = 'blue',
): { src: string; face?: { x: number; y: number } } {
  useSyncExternalStore(subscribe, () => version)
  const spec = bakeSpecOf(s, team)
  const hit = spec && stored(spec.key)
  if (hit) return { src: hit.src, face: { x: hit.x, y: hit.y } }
  if (spec) request(spec)
  return { src: portraitUrl(s.weapon, team) }
}
