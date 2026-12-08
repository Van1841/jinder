import { createApp } from './app.js';
import type { Llm } from './gemini.js';

/**
 * DEV ONLY. Runs the real API with a canned "AI" so you can test the app's AI paths without a Gemini key.
 * Never deploy this. Start it with: npm run dev:fake
 */
const fake: Llm = {
  async analysis({ prompt }) {
    const hi = prompt.includes('Devanagari');
    return JSON.stringify({
      opening: hi ? '[fake AI] अरे, यह मुश्किल दौर है। मैं देखता हूँ।' : '[fake AI] Ouch. That is a rough stretch. Let me look.',
      explanation: hi ? '[fake AI] आपकी प्रोफ़ाइल में कुछ चीज़ें ठीक की जा सकती हैं।' : '[fake AI] A few things in your profile are holding you back, and some can be fixed automatically.',
    });
  },
  async translate({ prompt }) {
    // Tags every string so you can see the whole pipeline work without a Gemini key.
    const arr = JSON.parse(prompt.slice(prompt.indexOf('[', prompt.indexOf('Input array:')))) as string[];
    return JSON.stringify(arr.map((s) => `[fake] ${s}`));
  },
  async chat({ turns }) {
    return `[fake AI] You said: "${turns[turns.length - 1].text.slice(0, 80)}". That sounds hard. Want me to analyse your profile?`;
  },
};

const port = Number(process.env.PORT || 8787);
createApp({
  llm: fake,
  translationCacheFile: null,
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
}).listen(port, () => console.log(`FAKE-AI server on http://localhost:${port} (dev only)`));
