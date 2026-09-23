import { Fragment, isValidElement, useMemo, type ReactNode } from 'react'

import { createTranslator, type MessageKey, type Translator } from '../i18n'
import { useLocaleStore } from '../store/locale'

export interface I18n extends Translator {
  /** 与 t() 相同，但占位符可以替换成 React 节点（高亮数字等） */
  rich(key: MessageKey, nodes: Record<string, ReactNode>): ReactNode
}

/** 复数判定用的数值：节点本身是数字 / 字符串，或是只包着一个数字的元素（如 <span>{n}</span>） */
function countOf(node: ReactNode): number {
  if (typeof node === 'number' || typeof node === 'string') return Number(node)
  if (isValidElement<{ children?: ReactNode }>(node)) return countOf(node.props.children)
  return NaN
}

export function useI18n(): I18n {
  const locale = useLocaleStore((s) => s.locale)
  return useMemo(() => {
    const tr = createTranslator(locale)
    return {
      ...tr,
      rich(key, nodes) {
        // 先取原始模板（不插值），再按 {name} 切分
        const template = tr.t(key)
        // {n|单数|复数}：按节点里的数字挑单复数，只出词
        const parts = template.split(/(\{\w+(?:\|[^|{}]*\|[^|{}]*)?\})/g)
        return parts.map((part, i) => {
          const m = /^\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}$/.exec(part)
          if (!m || !(m[1] in nodes)) return <Fragment key={i}>{part}</Fragment>
          const node = nodes[m[1]]
          if (m[2] === undefined) return <Fragment key={i}>{node}</Fragment>
          return <Fragment key={i}>{countOf(node) === 1 ? m[2] : m[3]}</Fragment>
        })
      },
    }
  }, [locale])
}
