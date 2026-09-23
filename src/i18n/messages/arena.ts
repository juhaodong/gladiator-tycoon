// 界面文案 · arena —— 经营主界面：登录 / 主页 / 日历 / 赛程 / 账本 / 状态栏。
// zh 是规范版本；en / de 必须与 zh 结构一致（defineMessages 做类型检查）。
// 占位符写法：{name}。需要插入 React 节点的占位符用 rich()（见 hooks/useI18n）。

import { defineMessages } from './define'

export const arena = defineMessages({
  zh: {
    signIn: {
      title: '竞技场经理',
      subtitle: 'Gladiator Tycoon —— 单机角斗士经营模拟',
      intro:
        '使用 Google 帐号登录以创建你的竞技场。存档将同步到你的私有 Firestore 文档；离线时也可继续游玩，联网后自动同步。',
      redirecting: '正在跳转……',
      button: '使用 Google 登录',
    },
    home: {
      title: '竞技场经理',
      subtitle: 'Gladiator Tycoon · Phase 2 MVP',
      signOut: '登出',
      managerPanel: '经理面板',
      testSponsor: '测试金主',
      stat: {
        name: '姓名',
        socialStatus: '社会地位',
        day: '第几日',
        roster: '斗士在册',
        gold: '金币',
        lifestock: '生活用品',
        prestige: '声望',
        influence: '影响力',
      },
      socialStatusValue: '{n} 级',
      dayValue: 'Day {n}',
      rosterValue: '{n} 人',
      nav: {
        recruitTitle: '招募斗士',
        recruitDesc: '花 {cost} 金币换一只未知。当前 {gold} g',
        collectionTitle: '斗士收藏',
        collectionDesc: '{n} 名斗士在册',
        battleTitle: '安排出战',
        battleDesc: '挑两个，让他们在网格里互殴',
      },
    },
  },
  en: {
    signIn: {
      title: 'Gladiator Tycoon',
      subtitle: 'A single-player gladiator management sim',
      intro:
        'Sign in with Google to found your arena. Your save syncs to a private Firestore document; you can keep playing offline and it syncs once you are back online.',
      redirecting: 'Redirecting…',
      button: 'Sign in with Google',
    },
    home: {
      title: 'Gladiator Tycoon',
      subtitle: 'Arena Manager · Phase 2 MVP',
      signOut: 'Sign out',
      managerPanel: 'Manager',
      testSponsor: 'Test patron',
      stat: {
        name: 'Name',
        socialStatus: 'Social rank',
        day: 'Day',
        roster: 'Roster',
        gold: 'Gold',
        lifestock: 'Supplies',
        prestige: 'Prestige',
        influence: 'Influence',
      },
      socialStatusValue: 'Rank {n}',
      dayValue: 'Day {n}',
      rosterValue: '{n}',
      nav: {
        recruitTitle: 'Recruit',
        recruitDesc: 'Pay {cost} gold for an unknown fighter. You have {gold} g',
        collectionTitle: 'Your Fighters',
        collectionDesc: 'Fighters on the roster: {n}',
        battleTitle: 'To Battle',
        battleDesc: 'Pick your fighters and let them brawl on the grid',
      },
    },
  },
  de: {
    signIn: {
      title: 'Gladiator Tycoon',
      subtitle: 'Eine Gladiatoren-Managementsimulation für einen Spieler',
      intro:
        'Melde dich mit Google an, um deine Arena zu gründen. Dein Spielstand wird in einem privaten Firestore-Dokument gespeichert; offline kannst du weiterspielen, die Synchronisierung erfolgt, sobald du wieder online bist.',
      redirecting: 'Weiterleitung …',
      button: 'Mit Google anmelden',
    },
    home: {
      title: 'Gladiator Tycoon',
      subtitle: 'Arena-Manager · Phase 2 MVP',
      signOut: 'Abmelden',
      managerPanel: 'Manager',
      testSponsor: 'Test-Gönner',
      stat: {
        name: 'Name',
        socialStatus: 'Stand',
        day: 'Tag',
        roster: 'Kader',
        gold: 'Gold',
        lifestock: 'Vorräte',
        prestige: 'Ansehen',
        influence: 'Einfluss',
      },
      socialStatusValue: 'Stufe {n}',
      dayValue: 'Tag {n}',
      rosterValue: '{n}',
      nav: {
        recruitTitle: 'Anwerben',
        recruitDesc: 'Zahle {cost} Gold für einen unbekannten Kämpfer. Du hast {gold} g',
        collectionTitle: 'Deine Kämpfer',
        collectionDesc: 'Kämpfer im Kader: {n}',
        battleTitle: 'In die Schlacht',
        battleDesc: 'Wähle deine Kämpfer und lass sie auf dem Raster kämpfen',
      },
    },
  },
})
