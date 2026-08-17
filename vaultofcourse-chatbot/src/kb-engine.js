// ============================================================
// VaultOfCourse Chatbot — Knowledge Base Engine
// Rule-based intent classification + retrieval + escalation + memory
// Produces the SAME output shape as LLM mode:
//   { intent, reply, page_link, escalate }
// ============================================================

class KBEngine {
  constructor(knowledgeBase, intentsConfig) {
    this.kb = knowledgeBase;
    this.intentsConfig = intentsConfig;
    this.escalationTriggers = intentsConfig.escalation_triggers.map(t => t.toLowerCase());

    // Conversation memory: tracks the last topic so follow-up
    // ("its duration", "how much does it cost") can be resolved.
    this.memory = { lastTopicType: null, lastTopicId: null, lastTopicName: null };
  }

  // ---------- Public entry point ----------
  handleMessage(rawMessage) {
    const message = this._resolvePronouns(rawMessage.trim());
    const lower = message.toLowerCase();

    // 1) Explicit human request always wins, skip everything else.
    if (this._matchesAny(lower, ["talk to a human", "talk to someone", "speak to a human",
      "real person", "human support", "customer care", "customer support agent"])) {
      return this._escalate("human_support");
    }

    // 2) Escalation-trigger keywords (payment, refund, corrections, disputes, bugs...)
    const escalationHit = this._checkEscalationTriggers(lower);
    if (escalationHit) {
      return this._escalate(escalationHit);
    }

    // 3) Intent classification + KB retrieval, in priority order.
    //    Order matters: quick greetings and strong FAQ matches are checked
    //    first; explicit "where can I find X" navigation phrasing is
    //    checked before topic handlers so it isn't shadowed by a topic
    //    handler that also happens to contain the same keyword (e.g. "free
    //    courses" matching the course handler instead of navigation);
    //    enrollment (a generic how-to) is checked before the course handler
    //    so a course-less "how do I enroll?" doesn't fall through to the
    //    course catalog message.
    const handlers = [
      this._tryGreeting,
      this._tryFaqStrongMatch,
      this._tryNavigation,
      this._tryCertificateVerification,
      this._tryCertificate,
      this._tryOfferLetter,
      this._tryInternship,
      this._tryWorkshop,
      this._tryTraining,
      this._tryEnrollment,
      this._tryCourse
    ];

    for (const handler of handlers) {
      const result = handler.call(this, lower, message);
      if (result) return result;
    }

    // 4) Nothing matched confidently -> unknown, never hallucinate.
    return {
      intent: "unknown",
      reply: CONFIG.UNKNOWN_MESSAGE,
      page_link: null,
      escalate: true
    };
  }

  // ---------- Memory ----------
  _setMemory(type, id, name) {
    this.memory = { lastTopicType: type, lastTopicId: id, lastTopicName: name };
  }

  _resolvePronouns(message) {
    const lower = message.toLowerCase();
    const pronounPattern = /\b(its|it's|it|this course|this program|that course|this one)\b/;
    if (pronounPattern.test(lower) && this.memory.lastTopicName) {
      // Splice the last known topic name in place of the pronoun so the
      // rest of the pipeline can match it normally.
      return message.replace(pronounPattern, this.memory.lastTopicName);
    }
    return message;
  }

  // ---------- Escalation ----------
  // Only fires on triggers that are unambiguous account-specific issues.
  // Plain "where's my X" / "X isn't showing yet" questions are answered
  // normally by the topic handlers (using the KB's stated processing
  // windows) — they only escalate here once a correction/dispute/payment
  // signal makes clear a human needs to check the account.
  _checkEscalationTriggers(lower) {
    // Payment / access-after-payment issues.
    const paymentWords = ["payment", "refund", "double charged", "money deducted", "unauthorized", "fraud"];
    if (paymentWords.some(t => lower.includes(t))) {
      return "payment_query";
    }
    const paidNoAccess = lower.includes("paid") &&
      (lower.includes("haven't received") || lower.includes("have not received") ||
       lower.includes("no access") || lower.includes("without access") || lower.includes("not received access"));
    if (paidNoAccess) {
      return "payment_query";
    }

    // Corrections / disputes on issued documents.
    const correctionWords = ["wrong name", "incorrect name", "incorrect details", "correction", "dispute", "incorrect"];
    if (correctionWords.some(t => lower.includes(t))) {
      if (lower.includes("certificate")) return "certificate_query";
      if (lower.includes("offer letter") || lower.includes("offer")) return "offer_letter_query";
      return "human_support";
    }

    // Technical/site problems.
    const technicalWords = ["not working", "error", "bug", "glitch", "hacked"];
    if (technicalWords.some(t => lower.includes(t))) {
      return "technical_support";
    }

    // Enrollment/account issues.
    if (lower.includes("account issue")) {
      return "human_support";
    }

    return null;
  }

  _escalate(intent) {
    return {
      intent,
      reply: CONFIG.ESCALATION_MESSAGE,
      page_link: null,
      escalate: true
    };
  }

  // ---------- Handlers ----------
  _tryGreeting(lower) {
    if (this._matchesAny(lower, ["hi", "hello", "hey", "what can you do", "who are you", "help me", "^help$"])) {
      // Avoid hijacking messages that merely contain "help" as part of a
      // longer support question, e.g. "help with my certificate".
      if (lower.trim() === "hi" || lower.trim() === "hello" || lower.trim() === "hey" ||
          lower.includes("what can you do") || lower.includes("who are you") ||
          lower.trim() === "help") {
        return {
          intent: "general_query",
          reply: "I can help with courses, training programs, internships, workshops, certificates, offer letters, and finding pages on our site. What would you like to know?",
          page_link: null,
          escalate: false
        };
      }
    }
    return null;
  }

  // Matches a message against data/knowledge_base.json FAQs only when there
  // is strong word overlap with a specific FAQ question, so a passing
  // mention of "certificate" doesn't get swallowed by an unrelated FAQ.
  _tryFaqStrongMatch(lower) {
    for (const faq of this.kb.faqs) {
      const faqWords = faq.question.toLowerCase().replace(/[?.,]/g, "").split(" ").filter(w => w.length > 3);
      if (faqWords.length === 0) continue;
      const hits = faqWords.filter(w => lower.includes(w)).length;
      if (hits / faqWords.length >= 0.75) {
        return { intent: "general_query", reply: faq.answer, page_link: null, escalate: false };
      }
    }
    return null;
  }

  _tryCertificateVerification(lower) {
    if (lower.includes("verify") && lower.includes("certificate")) {
      return {
        intent: "certificate_verification",
        reply: "You can verify any VaultOfCourse certificate using the certificate ID and the recipient's name on our verification page.",
        page_link: this.kb.certificates.verification_page,
        escalate: false
      };
    }
    if (lower.includes("verification page")) {
      return {
        intent: "certificate_verification",
        reply: "Here's our certificate verification page — just enter the certificate ID and name.",
        page_link: this.kb.certificates.verification_page,
        escalate: false
      };
    }
    return null;
  }

  _tryCertificate(lower) {
    if (!lower.includes("certificate")) return null;

    if (lower.includes("not showing") || lower.includes("don't see") || lower.includes("missing")) {
      return {
        intent: "certificate_query",
        reply: this.kb.certificates.not_showing_reason + " If it's been longer than that, please reach out on WhatsApp so support can check your account.",
        page_link: this.kb.certificates.dashboard_page,
        escalate: false
      };
    }
    if (lower.includes("download") || lower.includes("get my certificate") || lower.includes("access")) {
      return {
        intent: "certificate_query",
        reply: this.kb.certificates.how_to_download,
        page_link: this.kb.certificates.dashboard_page,
        escalate: false
      };
    }
    // generic certificate question
    return {
      intent: "certificate_query",
      reply: this.kb.certificates.how_to_download,
      page_link: this.kb.certificates.dashboard_page,
      escalate: false
    };
  }

  _tryOfferLetter(lower) {
    // Require the full phrase "offer letter" so generic verbs like "What
    // training programs do you offer?" don't false-positive here.
    if (!lower.includes("offer letter")) return null;

    if (lower.includes("not") && (lower.includes("received") || lower.includes("available"))) {
      return {
        intent: "offer_letter_query",
        reply: this.kb.offer_letters.not_available_reason + " If it's past that window, please contact us on WhatsApp so we can check your application.",
        page_link: this.kb.offer_letters.page,
        escalate: false
      };
    }
    return {
      intent: "offer_letter_query",
      reply: this.kb.offer_letters.where_to_find,
      page_link: this.kb.offer_letters.page,
      escalate: false
    };
  }

  _tryInternship(lower) {
    if (!lower.includes("internship") && !lower.includes("intern ")) return null;

    this._setMemory("internship", "internships", "the internship program");

    if (lower.includes("apply") || lower.includes("how can i apply") || lower.includes("application")) {
      return {
        intent: "internship_inquiry",
        reply: this.kb.internships.how_to_apply,
        page_link: this.kb.internships.apply_page,
        escalate: false
      };
    }
    if (lower.includes("paid") || lower.includes("unpaid") || lower.includes("stipend")) {
      return {
        intent: "internship_inquiry",
        reply: this.kb.internships.paid_status,
        page_link: this.kb.internships.page,
        escalate: false
      };
    }
    if (lower.includes("eligib")) {
      return {
        intent: "internship_inquiry",
        reply: this.kb.internships.eligibility,
        page_link: this.kb.internships.page,
        escalate: false
      };
    }
    if (lower.includes("how long") || lower.includes("duration")) {
      return {
        intent: "internship_inquiry",
        reply: this.kb.internships.duration,
        page_link: this.kb.internships.page,
        escalate: false
      };
    }
    if (lower.includes("certificate")) {
      return {
        intent: "internship_inquiry",
        reply: this.kb.internships.certificate_timeline,
        page_link: this.kb.internships.page,
        escalate: false
      };
    }
    // general internship overview
    return {
      intent: "internship_inquiry",
      reply: this.kb.internships.overview,
      page_link: this.kb.internships.page,
      escalate: false
    };
  }

  _tryWorkshop(lower) {
    if (!lower.includes("workshop")) return null;
    const match = this.kb.workshops.find(w => lower.includes(w.name.toLowerCase().split(" ")[0]));
    const w = match || this.kb.workshops[0];
    return {
      intent: "workshop_inquiry",
      reply: `${w.name} — duration: ${w.duration}, fee: ${w.fee}.`,
      page_link: w.page,
      escalate: false
    };
  }

  _tryTraining(lower) {
    if (!lower.includes("training")) return null;
    const match = this.kb.training_programs.find(t =>
      lower.includes(t.name.toLowerCase()) || t.name.toLowerCase().split(" ").some(w => w.length > 3 && lower.includes(w))
    );
    const t = match || this.kb.training_programs[0];
    this._setMemory("training", t.id, t.name);
    return {
      intent: "training_inquiry",
      reply: `${t.name} runs for ${t.duration} (${t.mode}), fee: ${t.fee}. Includes: ${t.includes}.`,
      page_link: t.page,
      escalate: false
    };
  }

  _tryCourse(lower) {
    const courseMentioned = lower.includes("course") || lower.includes("class") ||
      this.kb.courses.some(c => lower.includes(c.name.toLowerCase()) || lower.includes(c.category.toLowerCase()));
    if (!courseMentioned) return null;

    // "What courses are available?" -> list
    if (lower.includes("what courses") || lower.includes("which courses") || lower.includes("courses do you") || lower.includes("courses available")) {
      const names = this.kb.courses.map(c => c.name).join(", ");
      return {
        intent: "course_inquiry",
        reply: `We currently offer: ${names}. Let me know if you'd like details on any of these.`,
        page_link: this.kb.website_pages.all_courses,
        escalate: false
      };
    }

    if (lower.includes("free")) {
      const free = this.kb.courses.filter(c => c.fee.toLowerCase() === "free");
      if (free.length) {
        this._setMemory("course", free[0].id, free[0].name);
        return {
          intent: "course_inquiry",
          reply: `Our free course right now is ${free[0].name}. ${free[0].summary}`,
          page_link: this.kb.website_pages.free_courses,
          escalate: false
        };
      }
    }

    // Find a specific course match: full name, id, or any distinctive word
    // from the course name (e.g. "python" from "Python for Beginners").
    const STOPWORDS = new Set(["for", "with", "and", "the", "basics", "beginners", "fundamentals"]);
    const match = this.kb.courses.find(c => {
      if (lower.includes(c.name.toLowerCase())) return true;
      if (lower.includes(c.id.replace(/-/g, " "))) return true;
      const distinctiveWords = c.name.toLowerCase().split(" ").filter(w => w.length > 3 && !STOPWORDS.has(w));
      return distinctiveWords.some(w => lower.includes(w));
    });

    if (match) {
      this._setMemory("course", match.id, match.name);

      if (lower.includes("duration") || lower.includes("how long")) {
        return { intent: "course_inquiry", reply: `${match.name} runs for ${match.duration}.`, page_link: match.page, escalate: false };
      }
      if (lower.includes("fee") || lower.includes("cost") || lower.includes("price") || lower.includes("how much")) {
        return { intent: "course_inquiry", reply: `${match.name} costs ${match.fee}.`, page_link: match.page, escalate: false };
      }
      if (lower.includes("recorded") || lower.includes("live")) {
        return { intent: "course_inquiry", reply: `${match.name} is delivered as: ${match.mode}.`, page_link: match.page, escalate: false };
      }
      if (lower.includes("certificate")) {
        return { intent: "course_inquiry", reply: match.certificate ? `Yes, ${match.name} includes a certificate on completion.` : `${match.name} does not currently include a certificate.`, page_link: match.page, escalate: false };
      }
      if (lower.includes("enroll") || lower.includes("sign up") || lower.includes("join")) {
        return { intent: "course_inquiry", reply: `You can enroll in ${match.name} directly from its course page.`, page_link: match.page, escalate: false };
      }
      // general "what's included" / summary
      return {
        intent: "course_inquiry",
        reply: `${match.name} (${match.duration}, ${match.fee}): ${match.summary}`,
        page_link: match.page,
        escalate: false
      };
    }

    // "Which course is suitable for me?" - can't personally advise, point to catalog
    if (lower.includes("suitable") || lower.includes("recommend") || lower.includes("best course")) {
      return {
        intent: "course_inquiry",
        reply: "It depends on your interests and goals! Browse our full course catalog to see summaries of each, or tell me a topic you're interested in (e.g. cybersecurity, Python, marketing) and I can point you to the right one.",
        page_link: this.kb.website_pages.all_courses,
        escalate: false
      };
    }

    return {
      intent: "course_inquiry",
      reply: "Here's our full course catalog with durations, fees, and details.",
      page_link: this.kb.website_pages.all_courses,
      escalate: false
    };
  }

  _tryEnrollment(lower) {
    if (!lower.includes("enroll") && !lower.includes("access my course") && !lower.includes("sign up")) return null;

    // If a specific course is named, let the course handler answer with
    // course-specific enroll info instead of the generic flow.
    const namesSpecificCourse = this.kb.courses.some(c => lower.includes(c.name.toLowerCase()));
    if (namesSpecificCourse) return null;

    return {
      intent: "enrollment_query",
      reply: this.kb.enrollment.how_to_enroll,
      page_link: this.kb.enrollment.page,
      escalate: false
    };
  }

  _tryNavigation(lower) {
    const navPhrases = ["where can i find", "where do i find", "where is", "how do i get to", "navigate", "which page"];
    if (!navPhrases.some(p => lower.includes(p))) return null;

    // Note: offer letters, certificates, and certificate verification are
    // deliberately excluded here — they have dedicated handlers below with
    // richer, KB-backed answers (not just a bare page link), so a plain
    // "where can I find my offer letter" gets the fuller offer_letter_query
    // answer instead of being short-circuited into a generic nav link.
    const pageMap = [
      { keys: ["free course"], page: this.kb.website_pages.free_courses, label: "free courses page" },
      { keys: ["internship"], page: this.kb.website_pages.internships, label: "internships page" },
      { keys: ["course"], page: this.kb.website_pages.all_courses, label: "courses page" },
      { keys: ["training"], page: this.kb.website_pages.training_programs, label: "training programs page" },
      { keys: ["workshop"], page: this.kb.website_pages.workshops, label: "workshops page" },
      { keys: ["dashboard", "my account"], page: this.kb.website_pages.student_dashboard, label: "student dashboard" },
      { keys: ["faq"], page: this.kb.website_pages.faq, label: "FAQ page" },
      { keys: ["contact"], page: this.kb.website_pages.contact, label: "contact page" }
    ];

    for (const entry of pageMap) {
      if (entry.keys.some(k => lower.includes(k))) {
        return {
          intent: "website_navigation",
          reply: `Here's our ${entry.label}.`,
          page_link: entry.page,
          escalate: false
        };
      }
    }
    return null;
  }

  // ---------- Utils ----------
  _matchesAny(lower, phrases) {
    return phrases.some(p => lower.includes(p));
  }
}

// Export for both browser <script> usage and potential module bundling.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { KBEngine };
}
