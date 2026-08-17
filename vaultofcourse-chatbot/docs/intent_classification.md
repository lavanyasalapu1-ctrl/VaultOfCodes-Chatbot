# Intent Classification System

## Intent taxonomy

Defined in `data/intents.json`. Each intent has an `escalate` flag:
`false` (bot always answers), `true` (always hand off to WhatsApp), or
`"conditional"` (depends on the specific wording — see `escalate_when`).

| Intent | Escalates? | Example query |
|---|---|---|
| `course_inquiry` | No | "What is the fee for the Python course?" |
| `training_inquiry` | No | "Tell me about the full-stack training." |
| `internship_inquiry` | No | "How do I apply for an internship?" |
| `workshop_inquiry` | No | "Is the resume workshop free?" |
| `certificate_query` | Conditional | "Where can I download my certificate?" vs "My certificate details are incorrect." |
| `certificate_verification` | No | "How can I verify my certificate?" |
| `offer_letter_query` | Conditional | "Where's my offer letter?" vs "My name is wrong on my offer letter." |
| `enrollment_query` | Conditional | "How do I enroll?" vs "I paid but have no access." |
| `payment_query` | Yes | "I was double charged." |
| `website_navigation` | No | "Where can I find free courses?" |
| `technical_support` | Yes | "The site keeps giving me an error." |
| `human_support` | Yes | "I want to talk to a human." |
| `general_query` | No | "Hi, what can you help with?" |
| `unknown` | Yes | Anything with no confident KB match. |

## How classification works (rule-based mode)

`src/kb-engine.js` runs the message through an ordered pipeline
(`KBEngine.handleMessage`):

1. **Explicit human request** — checked first and always wins, regardless of
   any other keywords in the message.
2. **Escalation-trigger keywords** — a keyword list in
   `data/intents.json → escalation_triggers` (payment, refund, "wrong name",
   "not received", "not showing", "dispute", "error", "bug", etc.). A hit
   here is further disambiguated into `payment_query`, `certificate_query`,
   `offer_letter_query`, `technical_support`, or generic `human_support`
   based on which nearby keyword (e.g. "certificate" vs "offer letter")
   appears in the same message.
3. **Topic handlers**, tried in this order: certificate verification →
   certificate → offer letter → internship → workshop → training → course →
   enrollment → website navigation → general/FAQ. Each handler matches on
   keywords/phrases relevant to its domain and, on a match, retrieves the
   answer directly from `data/knowledge_base.json`.
4. **Fallback** — if no handler matches, intent is set to `unknown` and the
   bot returns the "I'm not able to find reliable information..." message
   with `escalate: true`, rather than guessing.

This ordering matters: e.g. escalation keywords are checked *before* topic
handlers so "My certificate details are incorrect" escalates instead of
being answered as a plain `certificate_query` "here's how to download it".

## How classification works (LLM mode)

When `CONFIG.USE_LLM_MODE = true`, the same taxonomy is enforced by the
system prompt (`docs/system_prompt.md`), which requires the model to return
one of the exact intent strings above as part of its structured JSON
response, and to set `escalate: true` for the same categories of query.
Because both modes are validated against the same test dataset
(`data/test_dataset.json`), switching modes doesn't change the contract the
UI relies on.

## Confidence and "don't guess" policy

The rule-based engine has no notion of a confidence score — it either finds
a specific keyword/domain match backed by a real KB entry, or it doesn't. If
it doesn't, the result is always `unknown` + escalate, never a partial or
invented answer. In LLM mode, the system prompt explicitly instructs the
model to prefer `unknown` + escalation over answering with information not
present in the injected knowledge-base snippets.
