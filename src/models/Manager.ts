// 经理面板的持久化结构。详见 docs/05-arena-management.md §1。

export interface Manager {
  name: string
  age: number
  gold: number
  lifestock: number
  prestige: number
  influence: number
  audience: number
  socialStatus: number
  dayIndex: number
  /**
   * 宿舍档位（BARRACKS_TIERS 的下标），决定名册上限。
   * 老存档没有这个字段 —— 一律按第 0 档读。
   */
  barracksTier?: number
}
