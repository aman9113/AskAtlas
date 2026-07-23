// lib/mockAI.js
//
// IMPORTANT HONESTY NOTE (read before wiring this to anything real):
// There is no public API from OpenAI, Google, Anthropic, or Perplexity that
// exposes the real queries real users type into ChatGPT / Gemini / AI
// Overviews / Claude / Perplexity. That data is private to each company.
//
// What THIS module does instead — and what real "AEO/GEO" tools like
// Ahrefs Brand Radar do under the hood — is generate REPRESENTATIVE sample
// prompts a customer plausibly would type into each engine for a given
// niche, so a business owner can see what an AI system might get asked
// about them. It's a simulation of likely intent, not captured traffic.
// Label it that way in your UI. Don't claim otherwise.
//
// OPTIONAL LIVE MODE: if you set ANTHROPIC_API_KEY in the environment,
// this module will actually send one representative prompt to Claude and
// show you the real answer it gives — so you can see how your business
// (or the topic generally) gets discussed. That part IS real. The other
// four engines stay as representative samples unless you plug in their
// respective APIs (OpenAI /v1/chat/completions, Google, Perplexity API).

const ENGINES = [
  { key: 'chatgpt', label: 'ChatGPT', color: '#6FE3B0' },
  { key: 'gemini', label: 'Gemini', color: '#7C9CFF' },
  { key: 'ai_overview', label: 'Google AI Overview', color: '#F2C14E' },
  { key: 'claude', label: 'Claude', color: '#C98BFF' },
  { key: 'perplexity', label: 'Perplexity', color: '#4FD1C5' },
];

const PROMPT_TEMPLATES = [
  'best {niche} near me',
  'how much should {niche} cost in 2026',
  '{niche} vs doing it myself, which is better',
  'what to ask before hiring for {niche}',
  'is {niche} worth it',
  'how to find a trustworthy {niche} provider',
  '{niche} red flags to avoid',
  'cheapest way to get {niche} done well',
];

function pickN(arr, n, seed) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(arr[(i + seed) % arr.length]);
  return out;
}

function generateAIPrompts(niche) {
  const clean = niche.trim().toLowerCase();
  const seed = clean.length;

  const byEngine = {};
  ENGINES.forEach((engine, idx) => {
    const prompts = pickN(PROMPT_TEMPLATES, 4, seed + idx).map((t) =>
      t.replaceAll('{niche}', clean)
    );
    byEngine[engine.key] = {
      label: engine.label,
      color: engine.color,
      prompts,
      simulated: true,
    };
  });

  return { engines: ENGINES, byEngine };
}

async function fetchLiveClaudeAnswer(niche) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const prompt = `Someone is searching for information about "${niche}". In 2-3 sentences, answer as if you were responding directly to a customer asking: "Is ${niche} worth it, and what should I know before hiring someone?"`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = (data.content || [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
    return text || null;
  } catch (e) {
    console.error('Live Claude call failed:', e.message);
    return null;
  }
}

module.exports = { generateAIPrompts, fetchLiveClaudeAnswer, ENGINES };
