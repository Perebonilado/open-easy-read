import type { TextModel } from '../types.js';

async function post(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number): Promise<any> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  // The status is enough to act on. The body can repeat the student's page, so it is not logged.
  if (!response.ok) throw new Error(`The model answered with status ${response.status}.`);
  return response.json();
}

export interface AnthropicOptions {
  apiKey: string;
  model: string;
  maxTokens?: number;
  /** Default: 2 minutes. */
  timeoutMs?: number;
}

export class AnthropicModel implements TextModel {
  readonly name: string;
  constructor(private readonly options: AnthropicOptions) {
    this.name = `anthropic:${options.model}`;
  }

  async complete({ system, user }: { system: string; user: string }): Promise<string> {
    const data = await post(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': this.options.apiKey, 'anthropic-version': '2023-06-01' },
      {
        model: this.options.model,
        max_tokens: this.options.maxTokens ?? 4096,
        system,
        messages: [{ role: 'user', content: user }],
      },
      this.options.timeoutMs ?? 120_000,
    );
    return (data.content ?? []).map((part: { text?: string }) => part.text ?? '').join('');
  }
}

export interface OpenAICompatibleOptions {
  /** For example http://localhost:11434/v1 for a model that runs on your own computer. */
  baseUrl: string;
  model: string;
  apiKey?: string;
  /** Default: 10 minutes, because a model on an ordinary computer can be slow. */
  timeoutMs?: number;
}

/** Works with any service that speaks the OpenAI chat format, including local ones. */
export class OpenAICompatibleModel implements TextModel {
  readonly name: string;
  constructor(private readonly options: OpenAICompatibleOptions) {
    this.name = `openai-compatible:${options.model}`;
  }

  async complete({ system, user }: { system: string; user: string }): Promise<string> {
    const data = await post(
      `${this.options.baseUrl.replace(/\/$/, '')}/chat/completions`,
      this.options.apiKey ? { authorization: `Bearer ${this.options.apiKey}` } : {},
      {
        model: this.options.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      },
      this.options.timeoutMs ?? 600_000,
    );
    return data.choices?.[0]?.message?.content ?? '';
  }
}
