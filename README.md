# Ask Atlas

A lead-gen tool: someone types their business type, you show them the real
questions customers ask about that niche on Reddit — plus a breakdown of the
kinds of prompts people run through AI answer engines (ChatGPT, Gemini,
Google AI Overviews, Claude, Perplexity) — then gate the full list behind
an email.

## Run it locally

```bash
npm install
npm start
# open http://localhost:3000
```

No API keys required to demo — everything runs on built-in template data.

## Project layout

```
server.js           Express app: all API routes
lib/mockReddit.js    Generates niche-specific Reddit-style questions
lib/mockAI.js        Generates representative AI-engine prompts (+ optional live Claude call)
public/index.html    Frontend (vanilla HTML/CSS/JS, no build step)
```

## Important: about the "AI prompts" data

No provider (OpenAI, Google, Anthropic, Perplexity) exposes real user
queries typed into their assistants — that data is private. What this app
shows instead are **representative sample prompts** generated for the
niche you searched — the same approach real "AEO/GEO" tools (e.g. Ahrefs
Brand Radar) use to estimate what an AI system might get asked about a
topic. The UI labels this clearly. Don't remove that label if you ship
this — it's the difference between an honest tool and a misleading one.

One exception: if you set `ANTHROPIC_API_KEY`, the app makes one **real**
call to Claude and shows its actual answer, so you can see how an AI
genuinely responds about your niche right now.

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start
```

## Wiring in real data (production checklist)

1. **Reddit questions** — replace `generateRedditQuestions()` in
   `lib/mockReddit.js` with:
   - Reddit's official API (OAuth app + PRAW-style client), or
   - A search API scoped to `site:reddit.com` (SerpAPI / Google
     Custom Search / Bing), then
   - One LLM call (Claude/GPT) per batch of threads, prompted to extract
     distinct questions + search intent + suggested subreddits as JSON.
   - Cache the structured result per niche in Postgres/Redis.

2. **Queueing** — right now `/api/search` uses a `setTimeout` to simulate
   an async pipeline. For real scraping + LLM latency, swap in a real
   queue: BullMQ + Redis (Node) or Celery (Python), with a worker process.

3. **Email delivery** — `/api/capture-email` currently just logs. Wire it
   to:
   - A transactional email API (Resend, SendGrid, Postmark)
   - A generated PDF of the full question list (Puppeteer renders an HTML
     template to PDF server-side)

4. **Leads storage** — replace the in-memory `leads` array with a
   Postgres table (or push straight into your CRM/ESP — Mailchimp,
   ConvertKit, etc. all have simple REST APIs for this).

5. **Deploying** — this is a plain Node/Express app, so it runs as-is on
   Railway, Render, Fly.io, or a basic VPS. `npm start` is the entry point.

## Design notes

Dark "console" palette (ink navy background, amber signal accent, six
distinct hues for the six data channels) with Fraunces for display type,
IBM Plex Sans for body, IBM Plex Mono for data/tags — chosen to read like
a research/signal-monitoring tool rather than a generic SaaS landing page.
The "source spectrum" bar on the left is the signature element: it shows,
at a glance, how many questions/prompts came from each channel.
