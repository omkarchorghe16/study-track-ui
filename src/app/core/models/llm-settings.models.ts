export type LlmProvider = 'ANTHROPIC' | 'OPENAI' | 'GROQ' | 'OLLAMA' | 'GEMINI';

export const LLM_PROVIDER_LABELS: Record<LlmProvider, string> = {
  ANTHROPIC: 'Anthropic (Claude)',
  OPENAI: 'OpenAI',
  GROQ: 'Groq (free tier)',
  OLLAMA: 'Ollama (local)',
  GEMINI: 'Google Gemini',
};

/** Environment variable on the API that holds each provider's key (Ollama needs none). */
export const LLM_API_KEY_VARIABLES: Record<LlmProvider, string> = {
  ANTHROPIC: 'ANTHROPIC_API_KEY',
  OPENAI: 'OPENAI_API_KEY',
  GROQ: 'GROQ_API_KEY',
  OLLAMA: '—',
  GEMINI: 'GEMINI_API_KEY',
};

/** A provider's defaults and whether its API key is set on the server. The key itself is never sent. */
export interface LlmProviderInfo {
  provider: LlmProvider;
  defaultModel: string;
  defaultBaseUrl: string;
  apiKeyRequired: boolean;
  apiKeyConfigured: boolean;
  /** Switched on for the app; a switched-off provider is never called. */
  enabled: boolean;
}

/** Response of GET/PUT /api/v1/settings/llm. `saved` is false while the server defaults apply. */
export interface LlmSettings {
  provider: LlmProvider;
  model: string;
  baseUrl: string;
  enabled: boolean;
  saved: boolean;
  providers: LlmProviderInfo[];
  /** The order every AI call tries, providers without a key left out. */
  fallbackOrder: LlmProvider[];
}

/** Body of PUT /settings/llm and POST /settings/llm/test. A blank baseUrl means the provider's default. */
export interface LlmSettingsRequest {
  provider: LlmProvider;
  model: string;
  baseUrl: string | null;
  enabled: boolean;
}

export interface LlmConnectionTest {
  ok: boolean;
  message: string;
  provider: LlmProvider;
  model: string;
}

/** The day's limit is used up, too busy or not reachable, or the key or model is wrong. */
export type LlmProviderProblem = 'DAY_LIMIT' | 'BUSY' | 'SETTINGS';

/** One model of a provider in GET /api/v1/settings/llm/usage: counted by the API for today; limits are requests per day. */
export interface LlmProviderUsage {
  provider: LlmProvider;
  model: string;
  requests: number;
  failedRequests: number;
  tokens: number;
  /** Missing until the provider has told it. */
  dailyLimit?: number;
  remaining?: number;
  toldAt?: string;
  /** Why it could not answer; missing once it answers again. */
  lastFailure?: LlmProviderProblem;
  lastFailedAt?: string;
  pausedUntil?: string;
}
