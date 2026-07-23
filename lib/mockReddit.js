// lib/mockReddit.js
//
// Generates realistic-shaped "customer question" data for a given niche.
// This is template-based mock data so the app runs with zero API keys.
//
// TO GO LIVE:
//   Swap generateRedditQuestions() for a real pipeline:
//     1. Pull threads via the Reddit API (PRAW-style OAuth) or a search API
//        scoped to site:reddit.com (SerpAPI / Google CSE / Bing).
//     2. Feed the raw thread titles + top comments to an LLM (Claude/GPT)
//        with a prompt like:
//          "Here are N Reddit threads about {niche}. Pull out the distinct
//           questions people are actually asking, classify the likely
//           search intent (informational / commercial / troubleshooting),
//           and suggest subreddits worth monitoring. Return JSON."
//     3. Cache the structured result per niche (Postgres/Redis) so repeat
//        searches are instant.

const INTENTS = [
  'Informational — early research, not ready to buy yet',
  'Commercial — comparing options before hiring/buying',
  'Troubleshooting — something already went wrong',
  'Price-sensitive — mainly wants to know what it costs',
  'Local — looking for a provider near them',
  'DIY vs. hire — deciding whether to do it themselves',
];

const QUESTION_TEMPLATES = [
  'How much does {niche} usually cost?',
  'Is it worth paying someone for {niche} or can I DIY it?',
  'What should I look for when hiring someone for {niche}?',
  'How long does {niche} actually take?',
  'What are the red flags of a bad {niche} provider?',
  'Best time of year to get {niche} done?',
  'How do I know if I actually need {niche}?',
  'What questions should I ask before booking {niche}?',
  'Is {niche} covered by insurance/warranty?',
  '{niche} quote seems high — is this normal?',
  'How often should {niche} be done?',
  'Can {niche} be done without [common complication]?',
  'What licenses/certifications matter for {niche}?',
  'Anyone regret going cheap on {niche}?',
  'What\u2019s a fair price range for {niche} in a mid-size city?',
  'How do I compare quotes for {niche}?',
  'Is {niche} a scam-prone industry — how do I vet someone?',
  'What does a good {niche} contract/agreement include?',
  'First time getting {niche} — what surprised you?',
  'Recommendations for {niche} that won\u2019t break the bank?',
];

const SUBREDDIT_POOL = [
  'smallbusiness', 'AskReddit', 'HomeImprovement', 'personalfinance',
  'entrepreneur', 'Frugal', 'LifeProTips', 'AskConsulting',
];

function niceCap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function slugify(niche) {
  return niche.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function pick(arr, n, seedOffset = 0) {
  const shuffled = [...arr];
  // deterministic-ish shuffle so results feel stable per niche, not random noise
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = (i + seedOffset * 7) % (i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, n);
}

function generateRedditQuestions(niche, count = 40) {
  const clean = niche.trim().toLowerCase();
  const seed = clean.length;

  const questions = [];
  const pool = pick(QUESTION_TEMPLATES, QUESTION_TEMPLATES.length, seed);

  for (let i = 0; i < count; i++) {
    const template = pool[i % pool.length];
    questions.push({
      question: niceCap(template.replaceAll('{niche}', clean)),
      search_intent: INTENTS[(i + seed) % INTENTS.length],
    });
  }

  const nicheSlug = slugify(clean);
  const subreddits = [
    ...(nicheSlug.length > 3 ? [nicheSlug] : []),
    ...pick(SUBREDDIT_POOL, 4, seed),
  ];

  const sources = subreddits.slice(0, 5).map((s, i) => ({
    subreddit: s,
    url: `https://reddit.com/r/${s}/search/?q=${encodeURIComponent(clean)}`,
  }));

  const bonus_topics = [
    `${niceCap(clean)} cost breakdown`,
    `${niceCap(clean)} vs DIY`,
    `Questions to ask before hiring ${clean}`,
    `${niceCap(clean)} horror stories (and how to avoid them)`,
    `Seasonal timing for ${clean}`,
  ];

  return { questions, subreddits: [...new Set(subreddits)], sources, bonus_topics };
}

module.exports = { generateRedditQuestions };
