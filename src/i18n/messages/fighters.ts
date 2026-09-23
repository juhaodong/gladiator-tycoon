// 界面文案 · fighters —— 斗士：招募 / 收藏 / 档案 / 卡片。
// zh 是规范版本；en / de 必须与 zh 结构一致（defineMessages 做类型检查）。
// 占位符写法：{name}。需要插入 React 节点的占位符用 rich()（见 hooks/useI18n）。

import { defineMessages } from './define'

export const fighters = defineMessages({
  zh: {
    recruit: {
      title: '招募斗士',
      cost: '每次招募花费 {cost} 金币。命运决定你拿到的是什么。',
      rolling: '抽取中……',
      button: '招募一名斗士',
      cantAfford: '金币不足以再招一人。',
      latest: '最近抽到',
    },
    collection: {
      title: '斗士收藏',
      count: '{n} 人在册',
      empty: '还没有斗士在你麾下。',
      goRecruit: '去招募一个',
    },
    detail: {
      back: '← 返回收藏',
      title: '斗士档案',
      proficiency: '武器熟练度',
      mode: '战斗模式',
      ruleBased: '规则型',
      llm: 'LLM agent',
      llmHint:
        'LLM 模式下 ta 的每个决策由 DeepSeek 实时推理。失败 / 超时 / 非法 → 自动回落规则型。',
      ruleHint: '复刻原型决策树：贴近 / 风筝 / 攻击 / 投降。无网络无 key 可用。',
      keySourcePlayer: '玩家覆盖',
      keySourceEnv: '.env 默认',
      keySourceNone: '未配置',
      keyNote: 'Key 仅保存在你的 Firestore 存档里。',
      noKey: '未配置 key —— 战斗时 LLM 调用会失败并自动回落到规则型。',
      sendOut: '派 ta 出战',
      fightNpc: '在 2D 网格上与一名 NPC 一战',
      cannotFight: '该斗士暂不可出战（{status}）',
    },
  },
  en: {
    recruit: {
      title: 'Recruit a Fighter',
      cost: 'Each recruit costs {cost} gold. Fate decides what you get.',
      rolling: 'Drawing…',
      button: 'Recruit a fighter',
      cantAfford: 'Not enough gold for another recruit.',
      latest: 'Latest recruit',
    },
    collection: {
      title: 'Your Fighters',
      count: 'On the roster: {n}',
      empty: 'No fighters under your banner yet.',
      goRecruit: 'Go recruit one',
    },
    detail: {
      back: '← Back to fighters',
      title: 'Fighter Dossier',
      proficiency: 'Weapon proficiency',
      mode: 'Combat mode',
      ruleBased: 'Rule-based',
      llm: 'LLM agent',
      llmHint:
        'In LLM mode every decision is reasoned live by DeepSeek. On failure, timeout or an illegal move it falls back to rule-based.',
      ruleHint:
        'The classic decision tree: close in / kite / attack / surrender. Works offline, no key needed.',
      keySourcePlayer: 'Your key',
      keySourceEnv: '.env default',
      keySourceNone: 'Not set',
      keyNote: 'The key is stored only in your Firestore save.',
      noKey: 'No key set — LLM calls will fail in battle and fall back to rule-based.',
      sendOut: 'Send into battle',
      fightNpc: 'Fight an NPC on the 2D grid',
      cannotFight: 'This fighter cannot fight right now ({status})',
    },
  },
  de: {
    recruit: {
      title: 'Kämpfer anwerben',
      cost: 'Jede Anwerbung kostet {cost} Gold. Das Schicksal entscheidet, wen du bekommst.',
      rolling: 'Wird gezogen …',
      button: 'Einen Kämpfer anwerben',
      cantAfford: 'Nicht genug Gold für eine weitere Anwerbung.',
      latest: 'Zuletzt angeworben',
    },
    collection: {
      title: 'Deine Kämpfer',
      count: 'Im Kader: {n}',
      empty: 'Noch keine Kämpfer unter deinem Banner.',
      goRecruit: 'Jetzt anwerben',
    },
    detail: {
      back: '← Zurück zu den Kämpfern',
      title: 'Kämpferakte',
      proficiency: 'Waffenfertigkeit',
      mode: 'Kampfmodus',
      ruleBased: 'Regelbasiert',
      llm: 'LLM-Agent',
      llmHint:
        'Im LLM-Modus wird jede Entscheidung live von DeepSeek getroffen. Bei Fehler, Zeitüberschreitung oder ungültigem Zug wird auf regelbasiert zurückgegriffen.',
      ruleHint:
        'Der klassische Entscheidungsbaum: annähern / auf Abstand halten / angreifen / aufgeben. Funktioniert offline, ohne Key.',
      keySourcePlayer: 'Eigener Key',
      keySourceEnv: '.env-Standard',
      keySourceNone: 'Nicht gesetzt',
      keyNote: 'Der Key wird nur in deinem Firestore-Spielstand gespeichert.',
      noKey:
        'Kein Key gesetzt — LLM-Aufrufe schlagen im Kampf fehl und fallen auf regelbasiert zurück.',
      sendOut: 'In den Kampf schicken',
      fightNpc: 'Gegen einen NPC auf dem 2D-Raster kämpfen',
      cannotFight: 'Dieser Kämpfer kann derzeit nicht kämpfen ({status})',
    },
  },
})
