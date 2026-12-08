// 3D 斗士模型的冒烟测试：每种武器 × 每种动作都能摆出姿势，没有 NaN，
// 并且同样的输入永远摆出同样的姿势（回放与直播一致的前提）。

import * as THREE from 'three'

import { RARES } from '../src/data/rares'
import { WEAPONS } from '../src/data/weapons'
import { IDLE_POSE, applyPose, type PoseState } from '../src/scene/fighter/pose'
import { buildRig, disposeRig } from '../src/scene/fighter/rig'
import { sampleLook } from '../src/scene/samples'

const POSES: PoseState[] = [
  IDLE_POSE,
  { ...IDLE_POSE, walk: 1, stride: 1.3 },
  { ...IDLE_POSE, action: 'strike', actionT: 0.3, swingDir: -1 },
  { ...IDLE_POSE, action: 'shoot', actionT: 0.5 },
  { ...IDLE_POSE, action: 'throw', actionT: 0.5 },
  { ...IDLE_POSE, hitT: 0.1, flash: 0.8 },
  { ...IDLE_POSE, unsteady: 1, time: 2 },
  { ...IDLE_POSE, down: 1 },
  { ...IDLE_POSE, dead: 1, fade: 0.4 },
]

/** 关节快照。盔缨、披风、长发、飘带、前襟是带状态的弹簧装饰件，不参与比较 */
function snapshot(root: THREE.Object3D): number[] {
  const out: number[] = []
  const walk = (o: THREE.Object3D) => {
    if (['crest', 'hair', 'cape', 'ribbon', 'flap'].includes(o.name)) return
    out.push(o.rotation.x, o.rotation.y, o.rotation.z, o.position.x, o.position.y, o.position.z)
    o.children.forEach(walk)
  }
  walk(root)
  return out
}

describe('scene/fighter rig + pose', () => {
  it.each(WEAPONS.map((w) => w.type))('%s：所有动作都摆得出来，且没有 NaN', (weapon) => {
    const rig = buildRig(sampleLook({ seed: 3 }), weapon)
    for (const p of POSES) {
      applyPose(rig, p)
      expect(snapshot(rig.root).every(Number.isFinite)).toBe(true)
    }
    disposeRig(rig)
  })

  it('同样的姿势输入 → 同样的关节角度', () => {
    const look = sampleLook({ seed: 11, female: true })
    const a = buildRig(look, 'Double')
    const b = buildRig(look, 'Double')
    const p: PoseState = { ...IDLE_POSE, action: 'strike', actionT: 0.33, time: 4.2 }
    applyPose(a, IDLE_POSE)
    applyPose(a, p)
    applyPose(b, p)
    expect(snapshot(a.root)).toEqual(snapshot(b.root))
  })

  it('投枪出手后手里是空的，收势后再拿回来', () => {
    const rig = buildRig(sampleLook({ seed: 5 }), 'Spire')
    applyPose(rig, { ...IDLE_POSE, action: 'throw', actionT: 0.5 })
    expect(rig.held?.scale.x).toBeLessThan(0.01)
    applyPose(rig, { ...IDLE_POSE, action: 'throw', actionT: 0.95 })
    expect(rig.held?.scale.x).toBe(1)
  })

  it.each(WEAPONS.map((w) => w.type))(
    '%s：每个稀有度都在面数预算内（≤ 4000 三角面，含武器）',
    (weapon) => {
      for (const r of RARES) {
        for (const female of [false, true]) {
          const look = { ...sampleLook({ seed: 9, rare: r.type, female }), team: 'red' as const }
          const rig = buildRig(look, weapon)
          const tris = rig.mesh!.geometry.attributes.position.count / 3
          expect(tris).toBeLessThanOrEqual(4000)
          disposeRig(rig)
        }
      }
    },
  )
})
