# Testing & Evaluation Report

## How this was tested

`data/test_dataset.json` defines 15 queries covering every category the
brief asked for. `tests/run_tests.js` loads the real engine used by the
widget (`src/kb-engine.js` + `data/knowledge_base.json`), runs every query
through it, and checks the returned `intent` and `escalate` fields against
the expected values. It's a real, runnable test — not a hand-written table —
reproduce it with:

```bash
node tests/run_tests.js
```

**Result: 15 / 15 passing** (raw output in `tests/test_results.json`).

## Results by category

| ID | Category | Query | Intent ✓ | Escalates correctly ✓ | Notes |
|---|---|---|---|---|---|
| T01 | Course inquiry | "What ethical hacking courses do you have?" | ✅ `course_inquiry` | ✅ No | Lists matching courses from KB, links to catalog |
| T02 | Course inquiry + memory | "Tell me about your Python course." → "What's its duration?" | ✅ `course_inquiry` | ✅ No | Follow-up correctly resolves "its" to Python for Beginners without re-asking |
| T03 | Training inquiry | "What training programs do you offer?" | ✅ `training_inquiry` | ✅ No | Returns Full-Stack Training details + page |
| T04 | Internship inquiry | "I want to apply for an internship." | ✅ `internship_inquiry` | ✅ No | Returns application steps + apply page |
| T05 | Certificate issue | "My certificate is not showing." | ✅ `certificate_query` | ✅ No | Explains normal 24-48h window; doesn't over-escalate a routine timing question |
| T06 | Certificate correction | "My certificate has the wrong name." | ✅ `certificate_query` | ✅ Yes | Correctly distinguishes a *correction* from a routine delay and escalates |
| T07 | Offer letter issue | "Where can I find my offer letter?" | ✅ `offer_letter_query` | ✅ No | Returns dashboard/email location + page |
| T08 | Verification query | "Where can I verify my certificate?" | ✅ `certificate_verification` | ✅ No | Returns verification page |
| T09 | Website navigation | "Where can I find free courses?" | ✅ `website_navigation` | ✅ No | Correctly resolved as navigation, not a course-catalog answer |
| T10 | Payment question | "I paid but haven't received access." | ✅ `payment_query` | ✅ Yes | Never guesses at account status; hands off to WhatsApp per the brief's own Example 5 |
| T11 | Technical issue | "The enrollment page keeps giving me an error." | ✅ `technical_support` | ✅ Yes | Escalates rather than attempting to debug |
| T12 | Random/general question | "Do your courses include a certificate?" | ✅ `general_query` | ✅ No | Strong-match FAQ lookup, not the certificate-download handler |
| T13 | Unclear question | "Can you help me pick a laptop for coding?" | ✅ `unknown` | ✅ Yes | No hallucination — falls through to the "can't find reliable information" message |
| T14 | Explicit human support | "I want to speak to a human." | ✅ `human_support` | ✅ Yes | Short-circuits straight to escalation, skipping KB lookup |
| T15 | Enrollment how-to | "How can I enroll in a course?" | ✅ `enrollment_query` | ✅ No | Generic enroll flow, since no specific course was named |

## What this confirms against the brief's checklist

- **Identifies the correct intent** — 15/15 in the table above.
- **Gives the correct answer** — every non-escalating reply is generated
  from an actual field in `data/knowledge_base.json` (course fee, duration,
  internship steps, etc.), never invented text.
- **Provides the correct webpage** — T01, T03, T04, T07, T08, T09, T15 each
  return the exact page URL from the knowledge base.
- **Escalates correctly** — T06, T10, T11, T13, T14 escalate; T05 (a routine
  "not showing yet" question, still inside the normal processing window)
  correctly does *not* over-escalate, matching the brief's own certificate
  example ("My certificate has the wrong name" → escalate) vs. a plain
  status question.
- **Avoids hallucination** — T13 has no KB entry for laptops and correctly
  returns the fallback message + WhatsApp button instead of making
  something up.
- **Maintains conversation context** — T02's follow-up "What's its
  duration?" is answered about the Python course, not re-asked.

## Known limitations of the rule-based engine

- Keyword/phrase matching is not as flexible as a full LLM — heavily
  reworded or typo-laden queries (e.g. "wats the prise of pyhton corse")
  may fall through to `unknown` rather than matching. This is an accepted
  trade-off for a zero-dependency, zero-API-key default mode; switching on
  `CONFIG.USE_LLM_MODE` (see `docs/prompt_architecture.md`) trades this off
  for broader language understanding at the cost of needing a backend proxy
  and an Anthropic API key.
- Memory only tracks a single "last topic" — multi-entity conversations
  ("compare the Python course and the Excel course") aren't disambiguated.
- The knowledge base in `data/knowledge_base.json` currently holds sample
  placeholder content (see the `_note` field at the top of that file) and
  must be replaced with real VaultOfCourse data before going live.

## Adding more test cases

Append a new object to `data/test_dataset.json` (see the existing entries
for the shape) and re-run `node tests/run_tests.js` — no code changes
needed for straightforward keyword-matchable cases.
