const https = require('https');
const http = require('http');

function normalizeNiche(niche) {
  return niche.trim().toLowerCase().replace(/\s+/g, ' ');
}

function extractQuestionsFromRedditPosts(posts, niche) {
  const cleanNiche = normalizeNiche(niche);
  const questions = (posts || [])
    .filter((post) => post && post.title)
    .map((post, index) => ({
      question: `${post.title.replace(/^\s+|\s+$/g, '')}`.replace(/\s+/g, ' '),
      search_intent: index % 2 === 0 ? 'Informational — early research, not ready to buy yet' : 'Commercial — comparing options before hiring/buying',
      source: post.source || 'reddit',
      score: post.score || 0,
    }))
    .slice(0, 10);

  const sources = (posts || []).slice(0, 5).map((post) => ({
    subreddit: post.subreddit || 'reddit',
    url: post.url || `https://www.reddit.com/search/?q=${encodeURIComponent(cleanNiche)}`,
  }));

  return { questions, sources };
}

function buildEnginePromptMap(rawPrompts, niche) {
  const cleanNiche = normalizeNiche(niche);
  const engineOrder = [
    { key: 'chatgpt', label: 'ChatGPT', color: '#6FE3B0' },
    { key: 'gemini', label: 'Gemini', color: '#7C9CFF' },
    { key: 'ai_overview', label: 'Google AI Overview', color: '#F2C14E' },
    { key: 'claude', label: 'Claude', color: '#C98BFF' },
    { key: 'perplexity', label: 'Perplexity', color: '#4FD1C5' },
  ];

  const byEngine = {};
  engineOrder.forEach((engine) => {
    const prompts = (rawPrompts && rawPrompts[engine.key]) || [];
    byEngine[engine.key] = {
      label: engine.label,
      color: engine.color,
      prompts: prompts.map((prompt) => prompt.replaceAll('{niche}', cleanNiche)),
      simulated: false,
    };
  });

  return byEngine;
}

function fetchJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    const req = client.get(url, { headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : null;
          resolve(parsed);
        } catch (error) {
          reject(error);
        }
      });
    });

    req.on('error', reject);
  });
}

async function fetchLiveRedditQuestions(niche) {
  const endpoint = process.env.REDDIT_API_URL;
  if (!endpoint) return null;

  try {
    const data = await fetchJson(endpoint.replace('{query}', encodeURIComponent(niche)));
    const posts = Array.isArray(data) ? data : (data?.posts || data?.data || []);
    return extractQuestionsFromRedditPosts(posts, niche);
  } catch (error) {
    console.error('Live Reddit API fetch failed:', error.message);
    return null;
  }
}

async function fetchLiveAIPrompts(niche) {
  const endpoint = process.env.AI_PROMPTS_API_URL;
  if (!endpoint) return null;

  try {
    const data = await fetchJson(endpoint.replace('{query}', encodeURIComponent(niche)));
    const prompts = data?.prompts || data || {};
    return buildEnginePromptMap(prompts, niche);
  } catch (error) {
    console.error('Live AI prompt fetch failed:', error.message);
    return null;
  }
}

module.exports = {
  normalizeNiche,
  extractQuestionsFromRedditPosts,
  buildEnginePromptMap,
  fetchLiveRedditQuestions,
  fetchLiveAIPrompts,
};
