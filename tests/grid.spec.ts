import { describe, expect, it } from 'vitest'

import { chebyshev, findPath, lineOfSight, posKey } from '../src/domain/combat/grid'

describe('grid', () => {
  describe('chebyshev', () => {
    it('对角和直线视为同距', () => {
      expect(chebyshev([0, 0], [3, 0])).toBe(3)
      expect(chebyshev([0, 0], [3, 3])).toBe(3)
      expect(chebyshev([5, 5], [5, 5])).toBe(0)
    })
  })

  describe('lineOfSight', () => {
    it('空场视线总是通畅', () => {
      expect(lineOfSight([0, 0], [10, 10], new Set())).toBe(true)
    })

    it('正中间墙阻挡水平视线', () => {
      const walls = new Set([posKey([5, 5])])
      expect(lineOfSight([0, 5], [10, 5], walls)).toBe(false)
    })

    it('墙旁边的视线不阻挡', () => {
      const walls = new Set([posKey([5, 4])])
      expect(lineOfSight([0, 5], [10, 5], walls)).toBe(true)
    })

    it('对角线视线穿墙判定', () => {
      const walls = new Set([posKey([3, 3])])
      expect(lineOfSight([0, 0], [6, 6], walls)).toBe(false)
    })
  })

  describe('findPath', () => {
    it('直线 3 格 octile 路径 cost = 6', () => {
      const r = findPath([0, 0], [3, 0], 10, 10, new Set(), new Set(), 100)
      expect(r).not.toBeNull()
      expect(r!.cost).toBe(6) // 直 ×3
      expect(r!.path).toEqual([
        [1, 0],
        [2, 0],
        [3, 0],
      ])
    })

    it('斜向 3 格 octile cost = 9', () => {
      const r = findPath([0, 0], [3, 3], 10, 10, new Set(), new Set(), 100)
      expect(r).not.toBeNull()
      expect(r!.cost).toBe(9)
    })

    it('cost 受 maxCost 限制', () => {
      const r = findPath([0, 0], [3, 0], 10, 10, new Set(), new Set(), 4)
      expect(r).toBeNull()
    })

    it('墙阻挡时绕路', () => {
      const walls = new Set([posKey([1, 0]), posKey([1, 1])])
      const r = findPath([0, 0], [2, 0], 10, 10, walls, new Set(), 100)
      expect(r).not.toBeNull()
      expect(r!.path.at(-1)).toEqual([2, 0])
    })
  })
})
