// 二次元头部原型的展示组件（工坊 ?view=anime / anime34 / animeside）

import { useEffect, useMemo } from 'react'

import { BARBARIAN_M, buildAnimeHead } from './head'

export function AnimeHead({ y }: { y: number }) {
  const head = useMemo(() => buildAnimeHead(BARBARIAN_M), [])
  useEffect(
    () => () => {
      head.traverse((o) => {
        const m = o as unknown as { geometry?: { dispose(): void } }
        m.geometry?.dispose()
      })
    },
    [head],
  )
  return <primitive object={head} position={[0, y, 0]} />
}
