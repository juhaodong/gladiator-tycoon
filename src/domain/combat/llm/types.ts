// LLM 客户端接口 —— domain 只见这个，具体 HTTP 实现在 services/llm/ 注入。

export interface LLMClient {
  chat(opts: { system: string; user: string; signal?: AbortSignal }): Promise<string>
}
