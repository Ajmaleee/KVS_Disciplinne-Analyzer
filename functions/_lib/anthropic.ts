import type { Env } from './env';
import { parseExtraction, type Extracted } from '../../shared/validate';
import { buildPrompt } from './gemini';

const OK_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/** Direct Claude API (Messages). Used when ANTHROPIC_API_KEY is set and the admin selects "Claude API". */
export async function extractViaAnthropic(env: Env, model: string, image: { mime: string; base64: string }, known: string[]): Promise<{ records: Extracted[]; rejected: number }> {
  if (!env.ANTHROPIC_API_KEY) throw new Error('The Claude API key is not set.');
  if (!OK_MIME.has(image.mime)) throw new Error('Claude cannot read this image format. Use JPG or PNG.');
  const body = JSON.stringify({
    model, max_tokens: 4096, temperature: 0,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: image.mime, data: image.base64 } },
      { type: 'text', text: `${buildPrompt(known)}\n\nRespond with ONLY a JSON object of the form {"records":[{"studentName":string|null,"class":string|null,"section":string|null,"reason":string|null,"originalReason":string|null,"confidence":number}]} and nothing else.` },
    ] }],
  });
  let lastErr = 'The Claude API did not respond.';
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' }, body });
    if (res.ok) {
      const data = (await res.json()) as { content?: { type: string; text?: string }[] };
      const text = (data.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
      if (!text) throw new Error('Claude returned an empty response for this image.');
      return parseExtraction(text);
    }
    if (res.status === 401) throw new Error('The Claude API key was rejected.');
    if (res.status === 404) throw new Error(`Claude model "${model}" was not found.`);
    lastErr = `The Claude API returned an error (${res.status}).`;
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(lastErr);
}
