// 庄园经营相关操作失败时抛的错误。
//
// message 仍是原来的中文（store 直接拿 message 显示，中文界面不变）；
// issues / head 是同一句话的结构化版本，界面可以用 i18n/glossary/ludus.ts 的
// ludusErrorText() 按当前语言重拼。

import type { LudusIssue } from '../domain/progression/roster'

export class LudusError extends Error {
  /** 逐条原因 */
  readonly issues: readonly LudusIssue[]
  /** 可选的前缀（如「优秀竞技场升不了：」） */
  readonly head?: LudusIssue

  constructor(message: string, issues: readonly LudusIssue[], head?: LudusIssue) {
    super(message)
    this.name = 'LudusError'
    this.issues = issues
    this.head = head
  }
}
