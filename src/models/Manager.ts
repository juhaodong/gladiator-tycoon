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
}
