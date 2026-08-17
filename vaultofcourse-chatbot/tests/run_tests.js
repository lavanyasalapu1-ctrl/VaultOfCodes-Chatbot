// Run with: node tests/run_tests.js
// Loads the same engine the browser widget uses (src/kb-engine.js) and
// scores it against data/test_dataset.json.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// Load config.js content manually since it's a browser global-style file
const configSrc = fs.readFileSync(path.join(ROOT, 'src/config.js'), 'utf8');
eval(configSrc.replace('const CONFIG', 'global.CONFIG'));

const { KBEngine } = require(path.join(ROOT, 'src/kb-engine.js'));

const kb = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/knowledge_base.json')));
const intents = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/intents.json')));
const tests = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/test_dataset.json')));

let pass = 0, fail = 0;
const results = [];

for (const t of tests) {
  const engine = new KBEngine(kb, intents);
  let result = engine.handleMessage(t.query);
  let followupResult = null;
  if (t.followup) {
    followupResult = engine.handleMessage(t.followup);
  }

  const intentOk = result.intent === t.expected_intent;
  const escalateOk = result.escalate === t.expected_escalate;
  const ok = intentOk && escalateOk;
  if (ok) pass++; else fail++;

  results.push({
    id: t.id,
    category: t.category,
    query: t.query,
    followup: t.followup || null,
    expected_intent: t.expected_intent,
    actual_intent: result.intent,
    expected_escalate: t.expected_escalate,
    actual_escalate: result.escalate,
    reply: result.reply,
    page_link: result.page_link,
    followup_reply: followupResult ? followupResult.reply : null,
    pass: ok
  });
}

console.log(JSON.stringify({ pass, fail, total: tests.length, results }, null, 2));
