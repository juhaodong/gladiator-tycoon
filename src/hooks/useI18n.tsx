import { Fragment, useMemo, type ReactNode } from 'react'

import { createTranslator, type MessageKey, type Translator } from '../i18n'
import { useLocaleStore } from '../store/locale'

export interface I18n extends Translator {
  /** 与 t() 相同，但占位符可以替换成 React 节点（高亮数字等） */
  rich(key: MessageKey, nodes: Record<string, ReactNode>): ReactNode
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
        const parts = template.split(/(\{\w+\})/g)
        return parts.map((part, i) => {
          const m = /^\{(\w+)\}$/.exec(part)
          return <Fragment key={i}>{m && m[1] in nodes ? nodes[m[1]] : part}</Fragment>
        })
      },
    }
  }, [locale])
}
