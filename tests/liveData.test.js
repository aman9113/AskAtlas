const test = require('node:test');
const assert = require('node:assert/strict');
const { extractQuestionsFromRedditPosts, buildEnginePromptMap } = require('../lib/liveData');

test('extractQuestionsFromRedditPosts converts Reddit posts into question objects', () => {
  const posts = [
    { title: 'How much does roof repair usually cost?', score: 120 },
    { title: 'Best roof repair company near me', score: 80 },
  ];

  const result = extractQuestionsFromRedditPosts(posts, 'roof repair');

  assert.equal(result.questions.length, 2);
  assert.match(result.questions[0].question, /roof repair/i);
  assert.match(result.questions[1].question, /roof repair/i);
  assert.equal(result.sources.length, 2);
});

test('buildEnginePromptMap normalizes model output into engine buckets', () => {
  const raw = {
    chatgpt: ['how much should roof repair cost', 'best roof repair near me'],
    gemini: ['is roof repair worth it'],
    ai_overview: ['roof repair red flags'],
    claude: ['what to ask before hiring roof repair'],
    perplexity: ['roof repair vs diy']
  };

  const result = buildEnginePromptMap(raw, 'roof repair');

  assert.equal(result.chatgpt.prompts.length, 2);
  assert.equal(result.gemini.prompts.length, 1);
  assert.equal(result.perplexity.prompts.length, 1);
  assert.equal(result.chatgpt.simulated, false);
});
