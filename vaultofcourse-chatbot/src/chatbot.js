// ============================================================
// VaultOfCourse Chatbot — UI Controller
// Handles: chat window, message rendering, typing indicator,
// suggested questions, page-link / WhatsApp buttons.
// Delegates all NLU/retrieval logic to KBEngine (kb-engine.js).
// ============================================================

(function () {
  let engine = null;
  let kbData = null;

  const el = {};

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    cacheElements();
    bindEvents();

    try {
      const [kbRes, intentsRes] = await Promise.all([
        fetch(CONFIG.KB_PATH),
        fetch(CONFIG.INTENTS_PATH)
      ]);
      kbData = await kbRes.json();
      const intentsData = await intentsRes.json();
      engine = new KBEngine(kbData, intentsData);
    } catch (e) {
      console.error("Failed to load knowledge base:", e);
    }

    renderSuggestedQuestions();
    renderMessage({
      sender: "bot",
      text: CONFIG.WELCOME_MESSAGE
    });
  }

  function cacheElements() {
    el.launcher = document.getElementById("chat-launcher");
    el.window = document.getElementById("chat-window");
    el.closeBtn = document.getElementById("chat-close");
    el.messages = document.getElementById("chat-messages");
    el.form = document.getElementById("chat-form");
    el.input = document.getElementById("chat-input");
    el.suggestions = document.getElementById("chat-suggestions");
  }

  function bindEvents() {
    el.launcher.addEventListener("click", toggleWindow);
    el.closeBtn.addEventListener("click", toggleWindow);
    el.form.addEventListener("submit", onSubmit);
  }

  function toggleWindow() {
    el.window.classList.toggle("open");
    el.launcher.classList.toggle("hide-badge");
    if (el.window.classList.contains("open")) {
      el.input.focus();
    }
  }

  function renderSuggestedQuestions() {
    const container = document.getElementById("chat-suggestions");
    container.innerHTML = "";
    CONFIG.SUGGESTED_QUESTIONS.forEach(q => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = q.label;
      chip.addEventListener("click", () => {
        handleUserMessage(q.query);
      });
      container.appendChild(chip);
    });
  }

  function onSubmit(e) {
    e.preventDefault();
    const text = el.input.value.trim();
    if (!text) return;
    el.input.value = "";
    handleUserMessage(text);
  }

  async function handleUserMessage(text) {
    renderMessage({ sender: "user", text });
    const typingEl = renderTyping();

    let response;
    try {
      if (CONFIG.USE_LLM_MODE) {
        response = await callLLMBackend(text);
      } else {
        response = engine.handleMessage(text);
      }
    } catch (err) {
      console.error("Chatbot error:", err);
      response = {
        intent: "unknown",
        reply: CONFIG.UNKNOWN_MESSAGE,
        page_link: null,
        escalate: true
      };
    }

    // Small artificial delay so the typing indicator feels natural.
    await sleep(400 + Math.random() * 400);
    typingEl.remove();

    renderMessage({
      sender: "bot",
      text: response.reply,
      pageLink: response.page_link,
      escalate: response.escalate,
      intent: response.intent
    });
  }

  async function callLLMBackend(text) {
    const res = await fetch(CONFIG.LLM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        memory: engine ? engine.memory : null
      })
    });
    if (!res.ok) throw new Error("LLM backend request failed");
    return res.json();
  }

  function renderMessage({ sender, text, pageLink, escalate, intent }) {
    const wrapper = document.createElement("div");
    wrapper.className = `msg ${sender}`;

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    wrapper.appendChild(bubble);

    if (sender === "bot" && pageLink) {
      const link = document.createElement("a");
      link.href = pageLink;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "action-btn page-link";
      link.textContent = "Open page →";
      wrapper.appendChild(link);
    }

    if (sender === "bot" && escalate) {
      const waLink = document.createElement("a");
      const number = (kbData && kbData.organization && kbData.organization.whatsapp_link) || "https://wa.me/";
      waLink.href = number;
      waLink.target = "_blank";
      waLink.rel = "noopener noreferrer";
      waLink.className = "action-btn whatsapp-btn";
      waLink.textContent = "💬 Contact WhatsApp Support";
      wrapper.appendChild(waLink);
    }

    el.messages.appendChild(wrapper);
    el.messages.scrollTop = el.messages.scrollHeight;
    return wrapper;
  }

  function renderTyping() {
    const wrapper = document.createElement("div");
    wrapper.className = "msg bot typing";
    wrapper.innerHTML = `<div class="bubble"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>`;
    el.messages.appendChild(wrapper);
    el.messages.scrollTop = el.messages.scrollHeight;
    return wrapper;
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }
})();
