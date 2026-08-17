# VaultOfCourse Website Support Chatbot

A first-level support and inquiry chatbot for the VaultOfCourse website,
built for the *AI Website Support Chatbot* intern project brief.

It answers course, training, internship, workshop, certificate, and
offer-letter questions straight from a structured knowledge base, helps
visitors navigate to the right page, and hands off to WhatsApp support the
moment a query needs a human — never guessing or inventing an answer.

## Quick start (see it running)

No build step, no API key required for the default mode. Serve from the
**project root** (not from inside `src/`) so the widget's relative fetches
to `../data/knowledge_base.json` resolve correctly:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/src/index.html in your browser
```

Click the brass key icon in the bottom-right corner to open the chat, or use
one of the suggested-question chips.

Run the automated test suite:

```bash
node tests/run_tests.js
```

## What's in this project

```
vaultofcourse-chatbot/
├── README.md                      ← you are here
├── src/                           ← the working chatbot (UI + logic)
│   ├── index.html                 ← demo host page with the widget embedded
│   ├── style.css                  ← chat widget visual design (responsive)
│   ├── config.js                  ← mode toggle, WhatsApp #, suggested questions
│   ├── kb-engine.js                ← intent classification + retrieval + escalation + memory
│   └── chatbot.js                 ← UI controller (chat window, typing indicator, buttons)
├── data/
│   ├── knowledge_base.json        ← structured KB (courses, internships, certs, pages...)
│   ├── intents.json               ← intent taxonomy + escalation trigger keywords
│   └── test_dataset.json          ← 15 test queries covering every required category
├── docs/
│   ├── system_prompt.md           ← system prompt for optional LLM mode
│   ├── prompt_architecture.md     ← how rule-based mode and LLM mode both work
│   ├── intent_classification.md   ← how intents are detected & prioritized
│   └── testing_report.md          ← test run results + analysis
└── tests/
    ├── run_tests.js               ← Node script that runs test_dataset.json against the real engine
    └── test_results.json          ← last recorded test run (15/15 passing)
```

## Two run modes

The chatbot works two ways, sharing the same UI and the same output
contract (`{ intent, reply, page_link, escalate }`) — see
`docs/prompt_architecture.md` for the full pipeline diagram.

1. **Rule-based mode (default, `CONFIG.USE_LLM_MODE = false`)** — a
   deterministic keyword/pattern engine (`src/kb-engine.js`) that reads
   directly from `data/knowledge_base.json`. Works fully offline, needs no
   API key, and is easy for non-technical staff to extend by editing the
   JSON files.
2. **LLM mode (optional, `CONFIG.USE_LLM_MODE = true`)** — the same UI
   instead calls a backend proxy that uses the system prompt in
   `docs/system_prompt.md` with the Anthropic API for more flexible natural
   language understanding. A backend is required so the API key is never
   exposed in the browser (see `docs/prompt_architecture.md` for the exact
   contract your proxy needs to implement, and point `CONFIG.LLM_ENDPOINT`
   at it).

## Populating real data

`data/knowledge_base.json` currently contains **sample/placeholder
content**, clearly flagged in its `_note` field. Before deploying this to
the real VaultOfCourse website:

1. Replace every course, training program, workshop, and internship entry
   with real names, fees, durations, and summaries.
2. Update `website_pages` with the real URLs for every page.
3. Update `organization.whatsapp_number` / `whatsapp_link` with the real
   support WhatsApp number.
4. Re-run `node tests/run_tests.js` to confirm nothing broke.

Because both run modes retrieve answers only from this file (see the
"Restrictions" section of `docs/system_prompt.md` and the "don't guess"
fallback in `kb-engine.js`), the chatbot cannot answer with information that
isn't in here — which is exactly what the brief's anti-hallucination
requirement asks for.

## Embedding on the live website

Copy the `src/` folder's four files (`style.css`, `config.js`,
`kb-engine.js`, `chatbot.js`) plus `data/knowledge_base.json` and
`data/intents.json` onto the site, add the launcher/window markup from
`index.html` into the site's page template (or inject it via JS), and load
the three scripts before `</body>`. Update `CONFIG.KB_PATH` /
`CONFIG.INTENTS_PATH` in `config.js` if you move the data files.

## Deliverables checklist (per the project brief)

- [x] Working AI chatbot — `src/` (open `index.html`)
- [x] Chatbot UI — chat button, window, messages, typing indicator,
      suggested questions, page-link buttons, WhatsApp button, responsive
      desktop/mobile layout
- [x] System prompt — `docs/system_prompt.md`
- [x] Prompt architecture — `docs/prompt_architecture.md`
- [x] Intent classification system — `data/intents.json` +
      `docs/intent_classification.md`
- [x] Knowledge base — `data/knowledge_base.json`
- [x] Website page routing — navigation handler in `kb-engine.js`
- [x] WhatsApp escalation flow — escalation triggers in `kb-engine.js` +
      WhatsApp button in `chatbot.js`
- [x] Test dataset — `data/test_dataset.json` (15 queries, all required
      categories)
- [x] Testing/evaluation report — `docs/testing_report.md` (15/15 passing,
      real run output in `tests/test_results.json`)
- [x] Source code — `src/`, `tests/`
- [x] README/setup documentation — this file

## Design notes

The visual identity ("vault/ledger" — deep ink-navy, brass-gold accents,
Fraunces display type, a brass key as the launcher icon) was chosen to
match VaultOfCourse's name rather than default AI-generated styling. See
`src/style.css` for the token system (colors, type, radii) if you want to
reskin it for the real brand guidelines.
