/**
 * Lightweight AI client wrapper supporting OpenAI via fetch and fallback dummy response.
 */

import fetch from 'node-fetch';

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';

export type AIModel = 'gpt-4' | 'gpt-3.5-turbo' | string;

export async function complete(prompt: string, model: AIModel = 'gpt-4') {
  if (!OPENAI_API_KEY) {
    return `DUMMY_RESPONSE: No OpenAI key set. Prompt was: ${prompt.slice(0, 400)}`;
  }

  const url = 'https://api.openai.com/v1/chat/completions';
  const body = {
    model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 800,
    temperature: 0.2
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`AI request failed: ${res.status} ${t}`);
  }

  const payload = await res.json();
  const text = payload?.choices?.[0]?.message?.content ?? payload?.choices?.[0]?.text ?? JSON.stringify(payload);
  return text;
}
