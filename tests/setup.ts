import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// 单测绝不打真实 LLM。
// BattleService 在没有 key 时会让全员落回规则型 Strategist —— 本地 .env 里有 key 时，
// 跑一场战斗就会真的去调 DeepSeek：慢、要钱、还让结果不可复现。
vi.stubEnv('VITE_DEEPSEEK_API_KEY', '')
