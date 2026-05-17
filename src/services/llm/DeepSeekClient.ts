// DeepSeek HTTP 客户端 —— OpenAI 兼容协议，浏览器直调（BYOK）。
// 注意：API key 会出现在浏览器 fetch headers 中。这是单机游戏 BYOK 的设计取舍，
// 详见 docs/08-llm-agent-system.md §9。

import type { LLMClient } from '../../domain/combat/llm/types'

export interface DeepSeekClientOptions {
  apiKey: string
  model?: string
  baseUrl?: string
  maxTokens?: number
  temperature?: number
}

interface DeepSeekResponse {
  choices: Array<{
    message: { role: string; content: string }
    finish_reason: string
  }>
  usage?: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

export class DeepSeekClient implements LLMClient {
  private apiKey: string
  private model: string
  private baseUrl: string
  private maxTokens: number
  private temperature: number

  constructor(opts: DeepSeekClientOptions) {
    this.apiKey = opts.apiKey
    this.model = opts.model ?? 'deepseek-chat'
    this.baseUrl = opts.baseUrl ?? 'https://api.deepseek.com/v1'
    this.maxTokens = opts.maxTokens ?? 200
    this.temperature = opts.temperature ?? 0.7
  }

  async chat(opts: { system: string; user: string; signal?: AbortSignal }): Promise<string> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: opts.user },
        ],
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        response_format: { type: 'json_object' },
      }),
      signal: opts.signal,
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`DeepSeek ${res.status}: ${text.slice(0, 200)}`)
    }
    const data = (await res.json()) as DeepSeekResponse
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== 'string') {
      throw new Error('DeepSeek: empty response')
    }
    return content
  }
}
