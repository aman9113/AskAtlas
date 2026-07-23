// server.js — Ask Atlas backend
//
// Endpoints:
//   POST /api/search           kick off (or return cached) results for a niche
//   POST /api/search-status    poll a queued job
//   POST /api/capture-email    store a lead, "send" the full list
//   GET  /api/autocomplete     instant niche suggestions
//
// Everything here runs on in-memory data so it works with zero setup.
// Swap the marked sections for a real DB (Postgres/Supabase), a real
// queue (BullMQ + Redis), and a real email sender (Resend/SendGrid).

const express = require('express');
const path = require('path');
const nodemailer = require('nodemailer');
require('dotenv').config();
const { generateRedditQuestions } = require('./lib/mockReddit');
const { generateAIPrompts, fetchLiveClaudeAnswer } = require('./lib/mockAI');
const { fetchLiveRedditQuestions, fetchLiveAIPrompts, normalizeNiche } = require('./lib/liveData');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- in-memory "database" (replace with Postgres/Supabase in production) ---
const cache = new Map(); // niche -> result payload
const jobs = new Map(); // niche -> { status, queuedAt }
const leads = []; // captured emails

function buildEmailContent(query, result) {
  const questions = (result && result.questions) || [];
  const aiPrompts = result && result.ai_prompts ? result.ai_prompts : {};
  const lines = [];
  lines.push(`Ask Atlas report for: ${query}`);
  lines.push('');
  lines.push(`Questions (${questions.length}):`);
  questions.forEach((q, i) => {
    lines.push(`${i + 1}. ${q.question}`);
    if (q.search_intent) lines.push(`   Intent: ${q.search_intent}`);
  });
  lines.push('');
  lines.push('AI prompt themes:');
  Object.entries(aiPrompts).forEach(([key, value]) => {
    const prompts = value && value.prompts ? value.prompts : [];
    if (prompts.length) {
      lines.push(`- ${value.label || key}:`);
      prompts.forEach((prompt) => lines.push(`  • ${prompt}`));
    }
  });
  lines.push('');
  lines.push('Thanks for using Ask Atlas.');
  return lines.join('\n');
}

async function sendEmailReport(email, query, result) {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const fromAddress = process.env.MAIL_FROM || smtpUser || 'aman@softmarketsolution.com';

  if (!smtpHost || !smtpUser || !smtpPass) {
    console.log(`[email] SMTP not configured; skipped sending to ${email}`);
    return { ok: true, skipped: true, reason: 'smtp_not_configured' };
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });

  const mailOptions = {
    from: fromAddress,
    to: email,
    subject: `Ask Atlas report for ${query}`,
    text: buildEmailContent(query, result),
  };

  await transporter.sendMail(mailOptions);
  return { ok: true, skipped: false };
}

const NICHE_SUGGESTIONS = [
  'roof repair', 'wedding photography', 'dog training', 'landscaping',
  'HVAC repair', 'personal training', 'divorce lawyer', 'tax preparation',
  'wedding planning', 'pest control', 'house cleaning', 'car detailing',
  'piano lessons', 'life coaching', 'bookkeeping', 'plumbing',
  'interior design', 'moving company', 'window cleaning', 'tutoring',
];

function normalize(niche) {
  return normalizeNiche(niche);
}

async function buildResult(niche) {
  const liveReddit = await fetchLiveRedditQuestions(niche);
  const liveAI = await fetchLiveAIPrompts(niche);
  const fallbackReddit = generateRedditQuestions(niche, 40);
  const fallbackAI = generateAIPrompts(niche);

  const reddit = liveReddit || fallbackReddit;
  const ai = liveAI ? { byEngine: liveAI } : fallbackAI;

  // Optional: one real Claude answer if ANTHROPIC_API_KEY is set.
  const liveClaudeAnswer = await fetchLiveClaudeAnswer(niche);

  return {
    status: 'complete',
    cached: false,
    questions: reddit.questions,
    subreddits: reddit.subreddits || fallbackReddit.subreddits,
    sources: reddit.sources || fallbackReddit.sources,
    bonus_topics: reddit.bonus_topics || fallbackReddit.bonus_topics,
    ai_prompts: ai.byEngine,
    live_claude_answer: liveClaudeAnswer, // null unless ANTHROPIC_API_KEY set
    data_source: liveReddit || liveAI ? 'live' : 'mock',
  };
}

// --- POST /api/search ---
app.post('/api/search', async (req, res) => {
  const { business } = req.body || {};
  if (!business || !business.trim()) {
    return res.status(400).json({ error: 'Tell us what your business does first.' });
  }

  const niche = normalize(business);

  if (cache.has(niche)) {
    return res.json({ ...cache.get(niche), cached: true, status: 'complete' });
  }

  // Simulate a short async pipeline (scrape + LLM pass) with a queue entry,
  // mirroring how a real version (Reddit fetch + LLM extraction) would behave.
  jobs.set(niche, { status: 'processing', queuedAt: Date.now() });

  setTimeout(async () => {
    try {
      const result = await buildResult(niche);
      cache.set(niche, result);
      jobs.set(niche, { status: 'complete' });
    } catch (e) {
      console.error(e);
      jobs.set(niche, { status: 'failed', error: 'Search failed. Please try again.' });
    }
  }, 1800);

  return res.json({ status: 'queued', queue_position: 1 });
});

// --- POST /api/search-status ---
app.post('/api/search-status', async (req, res) => {
  const { business } = req.body || {};
  const niche = normalize(business || '');
  const job = jobs.get(niche);

  if (!job) return res.json({ status: 'not_found' });

  if (job.status === 'complete') {
    return res.json(cache.get(niche) || { status: 'complete', questions: null });
  }
  if (job.status === 'failed') {
    return res.json({ status: 'failed', error: job.error });
  }
  return res.json({ status: 'queued', queue_position: 1 });
});

// --- GET /api/autocomplete ---
app.get('/api/autocomplete', (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  if (q.length < 3) return res.json({ suggestions: [] });
  const suggestions = NICHE_SUGGESTIONS.filter((s) => s.includes(q)).slice(0, 5);
  res.json({ suggestions });
});

// --- POST /api/capture-email ---
app.post('/api/capture-email', async (req, res) => {
  const { email, query } = req.body || {};
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Please provide a valid email.' });
  }

  const result = cache.get(normalize(query || '')) || null;
  leads.push({ email, query, at: new Date().toISOString() });

  try {
    const mailResult = await sendEmailReport(email, query, result);
    res.json({ ok: true, ...mailResult });
  } catch (e) {
    console.error('Email send failed:', e);
    res.status(500).json({ error: 'Email delivery failed.' });
  }
});

// simple lead export for the site owner, not linked from the UI
app.get('/api/_leads', (req, res) => {
  res.json({ count: leads.length, leads });
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Server error.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Ask Atlas running at http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('ANTHROPIC_API_KEY not set — AI panel will show simulated prompts only.');
  }
});
