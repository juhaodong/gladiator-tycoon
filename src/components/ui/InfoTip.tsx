// 通用的「词条说明」弹框：电脑上悬停就出，手机上点一下出、再点或点别处收起。
//
// 弹框挂在 document.body 上、按触发点的屏幕位置 fixed 定位 ——
// 游戏里的卡片几乎都切了角（clip-path）或 overflow-hidden，画在卡片里面的提示会被裁掉。
// 屏幕上方放得下就放上面，放不下放下面；左右夹在视口里。

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const GAP = 6
const MARGIN = 8

interface Props {
  /** 触发物（标签本身） */
  children: ReactNode
  /** 弹框内容 */
  content: ReactNode
  className?: string
  /** 弹框宽度（px） */
  width?: number
}

export function InfoTip({ children, content, className = '', width = 260 }: Props) {
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const tipRef = useRef<HTMLDivElement | null>(null)
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const open = hovered || pinned

  const place = useCallback(() => {
    const a = anchorRef.current
    const tip = tipRef.current
    if (!a || !tip) return
    const r = a.getBoundingClientRect()
    const h = tip.offsetHeight
    const w = tip.offsetWidth
    const vw = window.innerWidth
    const vh = window.innerHeight
    const top =
      r.top - GAP - h >= MARGIN ? r.top - GAP - h : Math.min(r.bottom + GAP, vh - h - MARGIN)
    const left = Math.max(MARGIN, Math.min(r.left, vw - w - MARGIN))
    setPos({ left, top })
  }, [])

  useLayoutEffect(() => {
    // layout effect 在绘制前跑：上一次的位置不会闪一下
    if (open) place()
  }, [open, place])

  // 点别处、滚动、改窗口大小都收起
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (anchorRef.current?.contains(t) || tipRef.current?.contains(t)) return
      setPinned(false)
      setHovered(false)
    }
    const close = () => {
      setPinned(false)
      setHovered(false)
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <>
      <span
        ref={anchorRef}
        role="button"
        tabIndex={0}
        className={`inline-block cursor-help ${className}`}
        // 只认鼠标悬停：触屏的「模拟悬停」会和点按打架
        onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
        onClick={(e) => {
          // 标签常常长在可点的卡片里，别把点击传上去
          e.stopPropagation()
          e.preventDefault()
          setPinned((p) => !p)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            setPinned((p) => !p)
          } else if (e.key === 'Escape') setPinned(false)
        }}
      >
        {children}
      </span>
      {open &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            style={{
              width: Math.min(width, window.innerWidth - MARGIN * 2),
              left: pos?.left ?? -9999,
              top: pos?.top ?? -9999,
            }}
            className="fixed z-[200] border border-gold-400/60 bg-night-950/97 px-3.5 py-3 text-left text-sm font-normal normal-case leading-relaxed tracking-normal text-ink-900 shadow-[0_8px_30px_rgba(0,0,0,.6)]"
            onClick={(e) => e.stopPropagation()}
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  )
}
