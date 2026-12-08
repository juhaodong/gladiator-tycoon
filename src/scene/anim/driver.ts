// 战斗里每个人一个：告诉它「现在该播哪个片段的第几秒」，换片段时从上一帧的姿势平滑混过去。
// 有一点状态（上一个片段的最后姿势、换片段的时刻），时间由外面给（节目时间，慢动作时自然变慢）。
import { type ClipPose, emptyPose, mixPose, sampleClip } from './clips'

export interface Want {
  clip: string
  /** 片段内的时间（秒） */
  time: number
  loop?: boolean
  travel?: number
  /** 同一个片段的两次播放用它区分（比如连续两次出招） */
  key?: string | number
  /** 从上一个片段混过来用多久（秒） */
  fade?: number
}

export class ClipDriver {
  private pose: ClipPose | null = null
  private prev: ClipPose | null = null
  private tmp: ClipPose | null = null
  private id = ''
  private changedAt = -1e9
  private last = -1e9

  /** now：节目时间。没有这个片段返回 null（调用方退回手摆姿势） */
  update(now: number, want: Want): ClipPose | null {
    this.tmp ??= emptyPose()
    if (!sampleClip(this.tmp, want.clip, want.time, want.loop, want.travel ?? 1)) return null
    const id = `${want.clip}#${want.key ?? ''}`
    // 时间倒退或跳了一大截（跳转、重看）：不混
    const jump = now < this.last || now - this.last > 0.5
    this.last = now
    if (!this.pose || this.pose.q.length !== this.tmp.q.length) {
      this.pose = emptyPose()
      this.prev = emptyPose()
      this.id = ''
    }
    if (id !== this.id) {
      if (this.id && !jump) {
        this.prev!.q.set(this.pose.q)
        this.prev!.hips = [...this.pose.hips]
        this.prev!.low = this.pose.low
        this.changedAt = now
      } else this.changedAt = -1e9
      this.id = id
    }
    const fade = want.fade ?? 0.15
    const w = jump ? 1 : (now - this.changedAt) / fade
    if (w >= 1) {
      this.pose.q.set(this.tmp.q)
      this.pose.hips = [...this.tmp.hips]
      this.pose.low = this.tmp.low
    } else {
      const k = Math.max(0, w)
      mixPose(this.pose, this.prev!, this.tmp, k * k * (3 - 2 * k))
    }
    return this.pose
  }
}
