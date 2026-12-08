// 顶栏：四项资源 + 一个登出。
//
// 上一版是四个「小标签 + 数字」并排，四项长得一模一样 ——
// 钱、名声、人脉、粮食在视觉上没有任何区别，扫一眼只看得到「四个数」。
// 现在每一项配一枚罗马味的刻纹（钱币 / 桂冠 / 神庙柱 / 双耳瓶），
// 中间用青铜细线断开，这样才能不读字就认出哪个是哪个。
//
// 登出从数字堆里挪出去了 —— 它不是一项资源，跟金币并排是分类错误。
// 现在是最右边一枚独立的小图标，隔着一道竖线。
//
// 配色的一条铁律：**深色 HUD 上的次要文字用 ink-300，绝不用 ink-500。**
// ink-* 是给羊皮纸用的墨色调色板，ink-500 (#7a6244) 压在 sand-950 (#14100c)
// 上根本读不出来 —— 何况这些标签只有 9px。字越小越需要对比度，不是越不需要。

import type { ReactNode } from 'react'

import { useI18n } from '../hooks/useI18n'

interface Props {
  gold: number
  prestige: number
  influence: number
  lifestock: number
  /** 距下一级社会地位还差多少声望；已顶格则为 null */
  toNextStatus: number | null
  email?: string
  onSignOut: () => void
  /** 点金币开账本 —— 顶栏报的是余额，账本报的是流速 */
  onOpenLedger: () => void
}

/** 生活用品低于这个数就开始示警。低于 0 就是已经在借钱买粮了。 */
const LIFESTOCK_WARN = 60

export function StatusBar({
  gold,
  prestige,
  influence,
  lifestock,
  toNextStatus,
  email,
  onSignOut,
  onOpenLedger,
}: Props) {
  const lowStock = lifestock < LIFESTOCK_WARN
  const { t } = useI18n()

  return (
    <div className="absolute right-6 top-4 z-20 flex items-stretch gap-2 max-md:static max-md:grid max-md:basis-full max-md:grid-cols-[repeat(4,minmax(0,1fr))_auto] max-md:gap-1">
      <Cell
        label={t('statusBar.gold')}
        value={gold}
        glyph={<CoinGlyph />}
        accent="text-gold-400"
        title={t('statusBar.goldTip')}
        onClick={onOpenLedger}
      />
      <Cell
        label={t('statusBar.prestige')}
        value={prestige}
        glyph={<WreathGlyph />}
        sub={
          toNextStatus === null ? t('statusBar.maxed') : t('statusBar.toNext', { n: toNextStatus })
        }
        title={
          toNextStatus === null
            ? t('statusBar.prestigeMaxTip')
            : t('statusBar.prestigeTip', { n: toNextStatus })
        }
      />
      <Cell
        label={t('statusBar.influence')}
        value={influence}
        glyph={<ColumnGlyph />}
        title={t('statusBar.influenceTip')}
      />
      <Cell
        label={t('statusBar.lifestock')}
        value={lifestock}
        glyph={<AmphoraGlyph />}
        accent={lowStock ? 'text-blood-400' : undefined}
        sub={
          lifestock < 0 ? t('statusBar.stockEmpty') : lowStock ? t('statusBar.stockLow') : undefined
        }
        subTone={lowStock ? 'text-blood-400' : undefined}
        title={lifestock < 0 ? t('statusBar.stockEmptyTip') : t('statusBar.stockTip')}
      />

      <button
        onClick={onSignOut}
        title={email ? t('statusBar.signOutAs', { email }) : t('statusBar.signOut')}
        aria-label={t('statusBar.signOut')}
        className="cut grid place-items-center bg-night-800/90 px-4 text-ink-500 shadow-[inset_0_0_0_1px_rgba(91,140,255,.45)] transition hover:text-gold-400"
      >
        <PowerGlyph />
      </button>
    </div>
  )
}

function Cell({
  label,
  value,
  glyph,
  accent = 'text-white',
  sub,
  subTone = 'text-ink-300',
  title,
  onClick,
}: {
  label: string
  value: number
  glyph: ReactNode
  accent?: string
  sub?: string
  subTone?: string
  title: string
  onClick?: () => void
}) {
  // 能点的那格给一个明确的可点样式；不能点的保持 div，
  // 免得整条栏看上去哪儿都能按，按下去又没反应。
  const Tag = onClick ? 'button' : 'div'
  return (
    // 四格等宽：数字长度天天在变，不定宽的话整条栏会左右抽搐
    <Tag
      onClick={onClick}
      className={`cut w-[7.5rem] bg-night-800/90 py-1.5 pl-4 pr-5 max-md:w-auto max-md:min-w-0 max-md:pl-2 max-md:pr-3 text-right leading-tight shadow-[inset_0_0_0_1px_rgba(91,140,255,.45)] [--cut:10px] ${
        onClick ? 'transition hover:bg-cobalt-500/30' : ''
      }`}
      title={title}
    >
      <div className="truncate text-[12px] tracking-[0.16em] text-ink-500 max-md:text-[11px] max-md:tracking-normal">
        {label}
      </div>
      <div className={`flex items-center justify-end gap-1.5 ${accent}`}>
        <span className="shrink-0 max-md:hidden">{glyph}</span>
        <span className="num text-2xl leading-none max-md:text-lg">{value.toLocaleString()}</span>
      </div>
      {/* 占位保高：只有两格有副标题，不留位置的话那两格会比另外两格矮一截 */}
      <div className={`h-[14px] truncate text-[12px] ${subTone}`}>{sub ?? ''}</div>
    </Tag>
  )
}

// ── 刻纹 ──────────────────────────────────────
// 全部 16×16，吃 currentColor。没有图标库（CLAUDE.md 里禁了），所以手画。
//
// 走了两版弯路，记下来免得再走一遍：
//   一版画细描边，14px 上桂冠糊成「∪」、神庙柱糊成「Ⅱ」；
//   二版放大到 16px、砍掉笔画，仍然糊 —— 因为 1.7px 的描边在 16px 的画布上
//   本身就占了十分之一，笔画之间根本留不出空隙。
// 结论：**这个尺寸下用实心剪影，不用描边。** 实心形状只靠轮廓就能认，
// 不依赖内部细节，16px 也立得住。

const S = { width: 16, height: 16, viewBox: '0 0 24 24' }

/** 钱币：实心圆挖一个内圈（evenodd）。 */
function CoinGlyph() {
  return (
    <svg {...S} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 5.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"
      />
    </svg>
  )
}

/** 桂冠：两片对开的叶瓣。剪影本身就是叶子的形状，不靠内部刻线。 */
function WreathGlyph() {
  return (
    <svg {...S} aria-hidden="true">
      <path fill="currentColor" d="M11.2 21.4C4.8 18.2 3 11.2 6.4 3.2c3.2 3 4.4 9 4.8 18.2z" />
      <path fill="currentColor" d="M12.8 21.4c6.4-3.2 8.2-10.2 4.8-18.2-3.2 3-4.4 9-4.8 18.2z" />
    </svg>
  )
}

/** 神庙柱：柱头、柱身、柱础三块实心。 */
function ColumnGlyph() {
  return (
    <svg {...S} aria-hidden="true">
      <rect x="2.5" y="3" width="19" height="3.6" rx="1.2" fill="currentColor" />
      <rect x="8.6" y="6.6" width="6.8" height="10.8" fill="currentColor" />
      <rect x="2.5" y="17.4" width="19" height="3.6" rx="1.2" fill="currentColor" />
    </svg>
  )
}

/** 双耳瓶：细颈、圆肚，两只耳挂在肩上。 */
function AmphoraGlyph() {
  return (
    <svg {...S} aria-hidden="true">
      <path
        fill="currentColor"
        d="M9.2 2.4h5.6v3.2c3.2 1.6 5.2 4.7 5.2 8.2a8 8 0 0 1-16 0c0-3.5 2-6.6 5.2-8.2V2.4z"
      />
      <path
        fill="currentColor"
        d="M8.6 5.6 4.4 8.2a1.1 1.1 0 0 0 1.2 1.9l3.6-2.2zM15.4 5.6l4.2 2.6a1.1 1.1 0 0 1-1.2 1.9l-3.6-2.2z"
      />
    </svg>
  )
}

/** 登出。这个是通用图标，描边反而更好认，就留着描边。 */
function PowerGlyph() {
  return (
    <svg {...S} fill="none" aria-hidden="true">
      <path
        d="M12 3.5v8M6.5 7a8 8 0 1 0 11 0"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}
