// ============================================================
// VaultOfCourse Chatbot — Configuration
// ============================================================

const CONFIG = {
  // Set to true only after you have deployed a backend proxy that calls the
  // Anthropic API using docs/system_prompt.md, and updated LLM_ENDPOINT below.
  // See docs/prompt_architecture.md for why the API key can't live here.
  USE_LLM_MODE: false,

  // Your backend proxy endpoint (never call api.anthropic.com directly from
  // the browser — that would expose your API key).
  LLM_ENDPOINT: "https://your-backend.example.com/api/chatbot",

  KB_PATH: "../data/knowledge_base.json",
  INTENTS_PATH: "../data/intents.json",

  BOT_NAME: "VaultOfCourse Assistant",

  WELCOME_MESSAGE:
    "Hi! I'm the VaultOfCourse assistant 👋 I can help with courses, internships, certificates, offer letters, and finding your way around the site. What can I help you with?",

  SUGGESTED_QUESTIONS: [
    { label: "🎓 Explore Courses", query: "What courses are available?" },
    { label: "💼 Internship Information", query: "Tell me about your internships." },
    { label: "📜 Certificate Verification", query: "How can I verify my certificate?" },
    { label: "📄 Offer Letter", query: "Where can I find my offer letter?" },
    { label: "🧑‍🏫 Training Programs", query: "What training programs do you offer?" },
    { label: "❓ General Help", query: "What can you help me with?" },
    { label: "💬 Contact Support", query: "I want to talk to a human." }
  ],

  ESCALATION_MESSAGE:
    "This needs our support team to check your account/details directly. Please reach out to us on WhatsApp and our team will help you from there.",

  UNKNOWN_MESSAGE:
    "I'm not able to find reliable information about that. Please contact our support team on WhatsApp for assistance."
};
