// 开场信。新玩家第一次进院子时唯一会读的东西，所以它必须一次说清三件事：
//   你是谁、这地方靠什么转、第一步做什么。
//
// 用信笺而不是「教程弹窗」：这个游戏里所有重要的通知都是信（讣告、借据），
// 保持同一种语言。它也顺带定下调子 —— 你是个经营者，不是英雄。

import { Button } from './Button'

interface Props {
  managerName: string
  gold: number
  onClose(): void
}

export function OpeningLetter({ managerName, gold, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/90 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-xl overflow-hidden rounded-sm bg-parchment-100 shadow-2xl shadow-black/80">
        <div className="h-1.5 bg-gradient-to-r from-bronze-600 via-bronze-400 to-bronze-600" />

        <div className="px-8 py-7 text-ink-900">
          <div className="text-[10px] uppercase tracking-[0.35em] text-ink-500">
            城邦执政官 · 致新任竞技场经理
          </div>
          <h2 className="mt-2 font-serif text-2xl tracking-wide">{managerName}：</h2>

          <div className="mt-4 space-y-3 font-serif text-[15px] leading-7">
            <p>
              这座角斗士学校现在归你了。院子、宿舍、一块空着的田，
              还有库房里 <span className="font-semibold text-blood-700">{gold.toLocaleString()}</span> 枚金币 ——
              这是全部家当。
            </p>
            <p>
              规矩很简单：<span className="font-semibold">买人、养人、送他们上沙地</span>。
              赢了拿彩头，观众看得高兴会成为你的人，人越多下一场门票越厚。
              你也可以自己攒局办赛，那时候门票就是你的。
            </p>
            <p>
              有两件事没人会替你兜底。
              <span className="font-semibold text-blood-700">死在沙地上的人不会回来</span> ——
              名册上少一个就是永远少一个。
              还有粮和债：仓里没粮就得买，钱不够就得借，借了到期还不上，这地方就不是你的了。
            </p>
            <p className="text-ink-700">
              先去市场挑个人吧。剩下的，院子里那卷单子会一步步告诉你。
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-ink-900/15 pt-4">
            <span className="text-[11px] text-ink-500">祝你活过这一季。</span>
            <Button onClick={onClose}>接下这摊子</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
