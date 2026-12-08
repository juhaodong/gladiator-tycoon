// 战斗纪事。句子由 domain/combat/narrate.ts 生成（纯函数、确定性），
// 这里只负责排版与上色 —— 以及给数值派留一个「看骰子」的开关。

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { REACTION_STYLES, type ReactionKind } from '../data/audience'
import { narrateBattle, type NarratedLine, type NarrationActor } from '../domain/combat/narrate'
import { useI18n } from '../hooks/useI18n'
import { narrationBook } from '../i18n/glossary/battle-narration'
import type { BattleEvent } from '../models/Battle'

export interface CrowdLogLine {
  kind: ReactionKind
  text: string
}

interface Props {
  events: readonly BattleEvent[]
  actors: ReadonlyMap<string, NarrationActor>
  /** 事件下标 → 看台在这条之后喊了什么。观众是纪事里的第三个声音。 */
  crowdByIndex?: ReadonlyMap<number, CrowdLogLine>
  /** bare = 仅内容，无外层边框/底色（用于嵌入合并面板） */
  bare?: boolean
  heightClass?: string
  /**
   * 叠在 3D 画面上（手机横屏）：13px 起、羊皮纸浅色字、人名按阵营上色。
   * ticker = 只显示最后两行的滚动字幕（不能滚、没有骰子开关）。
   */
  overlay?: boolean
  ticker?: boolean
  /** 从第一行开始读（赛后翻看整场），不自动滚到底 */
  fromTop?: boolean
}

const SIDE_CLS = { blue: 'text-[#7FA6FF] font-semibold', red: 'text-[#FF8A8E] font-semibold' }

/** 把句子里的人名按阵营上色（名字由调用方给好，和句子同一种语言） */
function colorNames(text: string, actors: ReadonlyMap<string, NarrationActor>) {
  const names = [...actors.values()]
    .filter((a) => a.name)
    .sort((a, b) => b.name.length - a.name.length)
  if (!names.length) return text
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(${names.map((a) => esc(a.name)).join('|')})`, 'g')
  return text.split(re).map((part, i) => {
    const a = names.find((n) => n.name === part)
    return a ? (
      <span key={i} className={SIDE_CLS[a.side as 'blue' | 'red'] ?? ''}>
        {part}
      </span>
    ) : (
      part
    )
  })
}

export function BattleLog({
  events,
  actors,
  crowdByIndex,
  bare = false,
  heightClass,
  overlay = false,
  ticker = false,
  fromTop = false,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [showStats, setShowStats] = useState(false)
  const i18n = useI18n()
  const { locale } = i18n

  // actors 里的名字由调用方按当前语言给好；这里只换模板词典
  const lines = useMemo(
    () => narrateBattle(events, actors, narrationBook(locale)),
    [events, actors, locale],
  )
  const visible = useMemo(() => {
    const v = showStats ? lines : lines.filter((l) => l.kind !== 'stat')
    // 字幕：只留最后两句正文（回合标题、意图、分隔线都不要）
    return ticker
      ? v.filter((l) => l.kind !== 'meta' && l.kind !== 'intent' && l.kind !== 'turn').slice(-2)
      : v
  }, [lines, showStats, ticker])

  // 只在"本来就贴着底"时才自动跟随新行。
  // 玩家手动往上翻看前面发生了什么时，不该被每一条新纪事拽回底部 —— 直播时纪事出得很快。
  const pinnedRef = useRef(!fromTop)
  useEffect(() => {
    const el = ref.current
    if (!el || !pinnedRef.current) return
    el.scrollTop = el.scrollHeight
  }, [visible.length])

  function onScroll() {
    const el = ref.current
    if (!el) return
    // 32px 的容差：贴着底附近都算"跟着看"
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32
  }

  const quote = (text: string) => i18n.t('battleLog.quote', { text })
  const height = heightClass ?? 'h-[460px]'
  const chrome = bare ? '' : 'rounded-md border border-stone-700 bg-stone-950'

  return (
    // 高度给在外层，滚动容器用 flex-1 去吃剩下的空间。
    // 原来 h-full 挂在滚动容器上，而它的父元素没有高度 —— 百分比高度无处可依，
    // 容器就被内容撑成一样高，于是 scrollHeight === clientHeight，永远滚不动。
    <div className={`relative flex min-h-0 flex-col ${height} ${chrome}`}>
      {!ticker && (
        <button
          onClick={() => setShowStats((v) => !v)}
          className={`absolute right-2 top-1 z-10 rounded-sm px-1.5 py-0.5 text-[12px] tracking-wider transition ${
            showStats
              ? 'bg-bronze-600/80 text-parchment-50'
              : 'bg-stone-800/80 text-ink-500 hover:text-bronze-400'
          }`}
          title={i18n.t('battleLog.statsTitle')}
        >
          {i18n.t('battleLog.stats')}
        </button>
      )}
      <div
        ref={ref}
        onScroll={onScroll}
        className={`min-h-0 w-full flex-1 px-3 leading-relaxed ${
          ticker ? 'overflow-hidden py-1' : 'overflow-y-auto py-3'
        } ${overlay ? 'battle-overlay text-[14px] text-parchment-100' : 'text-xs'}`}
      >
        {visible.map((line, i) => {
          // 一个事件可能拆成好几行 —— 观众的反应跟在这个事件的最后一行后面
          const last = i === visible.length - 1 || visible[i + 1].index !== line.index
          const crowd = last && !ticker ? crowdByIndex?.get(line.index) : undefined
          return (
            <div key={`${line.index}-${line.kind}-${i}`}>
              <Line
                line={line}
                overlay={overlay}
                rich={overlay ? colorNames(line.text, actors) : undefined}
                skillTag={i18n.t('battleLog.skillTag')}
                quote={quote}
              />
              {crowd && <CrowdRow line={crowd} />}
            </div>
          )
        })}
        {visible.length === 0 && (
          <span className="font-serif text-ink-500">{i18n.t('battleLog.notStarted')}</span>
        )}
      </div>
    </div>
  )
}

/** 看台的一句。字体与战斗纪事拉开：斜体 + 前面一个小图标。 */
function CrowdRow({ line }: { line: CrowdLogLine }) {
  const style = REACTION_STYLES[line.kind]
  return (
    <div className={`my-1 pl-3 font-serif italic ${style.cls}`}>
      <span className="mr-1 not-italic">{style.icon}</span>
      {line.text}
    </div>
  )
}

const TONE: Record<NonNullable<NarratedLine['tone']>, string> = {
  blood: 'text-blood-600',
  bronze: 'text-bronze-400',
  blue: 'text-blue-300',
  muted: 'text-ink-500',
  dodge: 'text-indigo-300',
}

/** 叠在 3D 画面上时底色是黑的：暗色调全部提亮，字号不小于 13px */
const TONE_OVERLAY: Record<NonNullable<NarratedLine['tone']>, string> = {
  blood: 'text-[#FF9A8A]',
  bronze: 'text-bronze-400',
  blue: 'text-blue-200',
  muted: 'text-parchment-200',
  dodge: 'text-indigo-200',
}

function Line({
  line,
  rich,
  overlay = false,
  skillTag,
  quote,
}: {
  line: NarratedLine
  /** 叠加模式下替换纯文本（人名已上色） */
  rich?: ReactNode
  overlay?: boolean
  skillTag: string
  quote(text: string): string
}) {
  const text: ReactNode = rich ?? line.text
  const tone = line.tone
    ? (overlay ? TONE_OVERLAY : TONE)[line.tone]
    : overlay
      ? 'text-parchment-100'
      : 'text-stone-300'
  const small = overlay ? 'text-[14px]' : 'text-[13px]'

  switch (line.kind) {
    case 'meta':
      return (
        <div className={`my-2 flex items-center gap-2 tracking-widest text-bronze-400 ${small}`}>
          <span className="h-px flex-1 bg-bronze-600/30" />
          <span className="font-serif">{text}</span>
          <span className="h-px flex-1 bg-bronze-600/30" />
        </div>
      )

    case 'turn':
      return <div className={`mt-2 font-serif ${small} tracking-wide ${tone}`}>{text}</div>

    case 'intent':
      return (
        <div className={`pl-3 ${small} ${overlay ? 'text-parchment-200' : 'text-ink-500'}`}>
          {text}
          {line.reasoning && (
            <div className="mt-0.5 border-l-2 border-bronze-600/40 pl-2 font-serif text-xs italic text-bronze-400/90">
              {quote(line.reasoning)}
            </div>
          )}
        </div>
      )

    case 'prose':
      return <p className={`pl-3 font-serif text-[14px] leading-6 ${tone}`}>{text}</p>

    case 'skill':
      return (
        <div className="my-0.5 pl-3 text-bronze-400">
          <span className="mr-1 inline-block rounded-sm bg-bronze-600 px-1 text-[12px] text-parchment-50">
            {skillTag}
          </span>
          <span className="font-serif text-[14px]">{text}</span>
        </div>
      )

    case 'grave':
      return (
        <p
          className={`my-1.5 border-l-2 border-blood-700/60 pl-3 font-serif text-sm font-semibold ${tone}`}
        >
          {text}
        </p>
      )

    case 'stat':
      return <div className="pl-6 font-mono text-[12px] text-stone-600">{text}</div>
  }
}
