# Prompt & System Architecture

## Two run modes, one output contract

The chatbot ships in **rule-based mode by default** — fully working with no
API key, offline-friendly, deterministic, and easy for non-technical staff to
maintain (it only reads `data/knowledge_base.json`).

It can optionally be switched to **LLM mode**, where `src/kb-engine.js`
forwards the query, retrieved KB snippets, and conversation memory to a
backend endpoint that calls the Anthropic API with the system prompt in
`docs/system_prompt.md`.

Both modes return the exact same shape, so `src/chatbot.js` (the UI layer)
never needs to know which mode produced the answer:

```json
{
  "intent": "course_inquiry",
  "reply": "Ethical Hacking Fundamentals is a 6-week, self-paced course...",
  "page_link": "https://vaultofcourse.com/courses/ethical-hacking-101",
  "escalate": false
}
```

## Pipeline (both modes)

```
User message
    │
    ▼
1. Normalize + update conversation memory
    │        (src/kb-engine.js: updateMemory())
    ▼
2. Intent classification
    │        rule-based: keyword/pattern matching against data/intents.json
    │        LLM mode:   model classifies as part of the JSON response
    ▼
3. Escalation check
    │        keyword triggers (payment, refund, "wrong name", "human", etc.)
    │        + intent-level escalate flags from data/intents.json
    ▼
4. Retrieval (RAG-style, KB only)
    │        pull matching entry from data/knowledge_base.json
    │        (course by name/category, internship info, certificate info...)
    ▼
5. Response assembly
    │        fill {intent, reply, page_link, escalate}
    │        if escalate === true → show WhatsApp button instead of / with reply
    │        if no KB match found → intent = "unknown", escalate = true
    ▼
Rendered in chat window (src/chatbot.js)
```

## Why a backend is required for LLM mode

The Anthropic API key must never be exposed in client-side JavaScript. LLM
mode expects a small backend/serverless proxy (not included, since it's
infra-specific) that:

1. Receives `{ message, kb_snippets, memory }` from the browser.
2. Calls `POST https://api.anthropic.com/v1/messages` with the system prompt
   from `docs/system_prompt.md`, model `claude-sonnet-4-6`, and the user
   message.
3. Returns the parsed JSON object back to the browser.

`src/config.js` has a single `LLM_ENDPOINT` constant to point at this proxy.
Until it's configured, the widget automatically stays in rule-based mode —
see `USE_LLM_MODE` in `src/config.js`.

## Conversation memory

`kb-engine.js` keeps a small in-memory object per session:

```js
{
  lastTopicType: "course",       // "course" | "internship" | "certificate" | ...
  lastTopicId: "ethical-hacking-101"
}
```

Pronoun-style follow-ups ("its duration", "how much does it cost") are
rewritten internally to reference `lastTopicId` before classification runs
again, so "What's its duration?" after "Tell me about your Python course"
resolves to the Python course without asking the student to repeat
themselves.

## Smart routing summary

| Situation | Action |
|---|---|
| KB has a direct answer | Answer + relevant page link |
| KB has a page but no full answer | Redirect to the page |
| Query matches an escalation trigger | Escalation message + WhatsApp button |
| No KB match / low confidence | `unknown` intent → "can't find reliable info" + WhatsApp button |
| Student explicitly asks for a human | Immediate escalation, skip KB lookup |
