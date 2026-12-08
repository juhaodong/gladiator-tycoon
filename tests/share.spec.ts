import { describe, expect, it } from 'vitest'

import { runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { gunzip, gzip } from '../src/lib/gzip'
import type { SharedBattle } from '../src/models/Battle'
import { watchIdFromPath } from '../src/services/ShareService'

describe('分享战斗', () => {
  it('5v5 一整场压完远小于 Firestore 单文档上限，解压回来一字不差', async () => {
    const roster = (base: number) =>
      Array.from({ length: 5 }, (_, i) =>
        generateFighter(new Rng(base + i), { id: `f${base + i}` }),
      )
    const blueRoster = roster(100)
    const redRoster = roster(200)
    const out = await runBattle({ blueRoster, redRoster, seed: 4242 })
    const shared: SharedBattle = {
      v: 1,
      ownerId: 'u1',
      createdAt: 1,
      tier: 'weekly',
      hosted: true,
      ticket: 'standard',
      attendance: 1200,
      seed: 4242,
      startMood: 45,
      blueRoster,
      redRoster,
      events: out.events,
      result: out.result,
    }
    const json = JSON.stringify(shared)
    const packed = await gzip(json)
    // 规则里卡 900 KB；留足余量
    expect(packed.byteLength).toBeLessThan(400_000)
    expect(await gunzip(packed)).toBe(json)
  })

  it('只认 /watch/<id>', () => {
    expect(watchIdFromPath('/watch/AbC123xyz')).toBe('AbC123xyz')
    expect(watchIdFromPath('/watch/AbC123xyz/')).toBe('AbC123xyz')
    expect(watchIdFromPath('/watch/')).toBeNull()
    expect(watchIdFromPath('/watch/a/b')).toBeNull()
    expect(watchIdFromPath('/')).toBeNull()
  })
})
