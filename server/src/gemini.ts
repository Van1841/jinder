import { GoogleGenAI, Type } from '@google/genai';

/** The only place that knows about Gemini. Everything else talks to this small interface. */
export interface Llm {
  analysis(args: { system: string; prompt: string }): Promise<string>;
  chat(args: { system: string; turns: { role: 'user' | 'assistant'; text: string }[] }): Promise<string>;
  /** Translate a JSON array of strings; returns a JSON array of the same length. */
  translate(args: { system: string; prompt: string }): Promise<string>;
}

const TIMEOUT_MS = 8000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('llm_timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export function createGemini(apiKey: string, model: string, translateModel: string = model): Llm {
  const ai = new GoogleGenAI({ apiKey });
  return {
    async analysis({ system, prompt }) {
      const res = await withTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: system,
            temperature: 0.8,
            maxOutputTokens: 500,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: { opening: { type: Type.STRING }, explanation: { type: Type.STRING } },
              required: ['opening', 'explanation'],
            },
          },
        }),
        TIMEOUT_MS,
      );
      return res.text ?? '';
    },
    async translate({ system, prompt }) {
      const res = await withTimeout(
        ai.models.generateContent({
          model: translateModel,
          contents: prompt,
          config: {
            systemInstruction: system,
            temperature: 0.2,
            maxOutputTokens: 32000,
            responseMimeType: 'application/json',
            responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        }),
        90_000,
      );
      return res.text ?? '';
    },
    async chat({ system, turns }) {
      const res = await withTimeout(
        ai.models.generateContent({
          model,
          contents: turns.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.text }] })),
          config: { systemInstruction: system, temperature: 0.9, maxOutputTokens: 300 },
        }),
        TIMEOUT_MS,
      );
      return res.text ?? '';
    },
  };
}
