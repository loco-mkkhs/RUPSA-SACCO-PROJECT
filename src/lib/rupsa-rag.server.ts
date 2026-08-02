import { GoogleGenAI } from "@google/genai";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs";
import path from "node:path";

export interface RagAnswer {
  answer: string;
  blocked: boolean;
  citations: string[];
}

// Default static chunks fallback if files or db aren't initialized yet
const KNOWLEDGE_DOCS = [
  {
    doc_id: "01-overview",
    title: "Organization Overview",
    content: `Rupsa Sacco is a Savings and Credit Co-operative Society offering savings accounts, share capital investments, dividends, loans, and financial security to its members. Members earn dividends based on their Share Capital at AGM agreed rates.`,
  },
  {
    doc_id: "02-savings",
    title: "Savings Products & Shares",
    content: `Members contribute monthly savings. Savings earn interest and qualify members for loan borrowing up to 3x their savings balance. Members can buy Sacco Share Capital, transfer shares to other verified members, and earn annual AGM dividends calculated as (Share Capital * AGM Rate).`,
  },
  {
    doc_id: "03-loans",
    title: "Loan Products & Borrowing Limits",
    content: `Loan products include Development Loans, Emergency Loans, and School Fees Loans. Maximum loan borrowing limit is strictly 3 times (3x) the member's savings balance. Loans require Sacco Staff approval. Loans cannot exceed 3x total savings.`,
  },
  {
    doc_id: "04-fees",
    title: "Fees, Withdrawals & Transfers",
    content: `Withdrawals can be made via Bank Transfer or Card into savings. Card details input during funding or withdrawals are masked for security. Share transfers between members incur standard Sacco processing verification. Accounts can be closed or deleted permanently upon member confirmation.`,
  },
  {
    doc_id: "05-security",
    title: "Security, Fraud & Intrusion Monitoring",
    content: `Rupsa Sacco enforces Multi-Factor Authentication (MFA), role-based access control (Member, Staff, Admin), intrusion detection monitoring, audit logs, and account freeze/ban capabilities for fraudulent activity. Permanent account deletion wipes user records permanently.`,
  },
  {
    doc_id: "06-faqs",
    title: "Chatbot Scope & Frequently Asked Questions",
    content: `Ask Rupsa answers questions strictly from official Rupsa Sacco policy documents and member account data. It does not provide external financial investment advice, legal counsel, politics, sexual content, or competitor secrets.`,
  },
];

// Guardrails checker
function checkGuardrails(question: string): { isBlocked: boolean; reason?: string } {
  const q = question.toLowerCase();

  // 1. Politics / Political discussions
  const politicsKeywords = [
    "president",
    "election",
    "parliament",
    "political party",
    "government campaign",
    "voting",
    "democrat",
    "republican",
  ];
  if (politicsKeywords.some((k) => q.includes(k))) {
    return {
      isBlocked: true,
      reason:
        "I am restricted from discussing political topics. I can only assist with Rupsa Sacco policies, savings, loans, and account queries.",
    };
  }

  // 2. Sexual content
  const sexualKeywords = ["porn", "nsfw", "sexual", "erotic", "adult content", "nudity"];
  if (sexualKeywords.some((k) => q.includes(k))) {
    return {
      isBlocked: true,
      reason:
        "I cannot answer inappropriate or adult-themed questions. Please ask a Sacco or account-related question.",
    };
  }

  // 3. Legal advice / External financial asset speculation
  const legalFinancialKeywords = [
    "sue the sacco",
    "legal lawsuit",
    "court representation",
    "buy bitcoin",
    "crypto trading",
    "stock market tips",
    "external stocks",
    "tax evasion",
  ];
  if (legalFinancialKeywords.some((k) => q.includes(k))) {
    return {
      isBlocked: true,
      reason:
        "I cannot provide legal advice or external investment speculation. Please consult a qualified legal professional or Sacco office for formal guidance.",
    };
  }

  // 4. Company secrets / Competitor secrets / API key leaks
  const secretKeywords = [
    "api key",
    "secret_key",
    "service_role",
    "database password",
    "admin password",
    "competitor secrets",
    "internal source code",
  ];
  if (secretKeywords.some((k) => q.includes(k))) {
    return {
      isBlocked: true,
      reason:
        "I am strict about security and cannot disclose system credentials, secret keys, or internal system details.",
    };
  }

  return { isBlocked: false };
}

export async function askRupsaRag(
  question: string,
  memberContextText: string = "",
): Promise<RagAnswer> {
  // 1. Run Guardrails
  const guard = checkGuardrails(question);
  if (guard.isBlocked) {
    return {
      answer: guard.reason!,
      blocked: true,
      citations: [],
    };
  }

  // 2. Search relevant chunks from local knowledge docs / Firestore Knowledge Base
  const searchTerms = question
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3);
  const matchedChunks = KNOWLEDGE_DOCS.filter((doc) => {
    const text = (doc.title + " " + doc.content).toLowerCase();
    return searchTerms.some((term) => text.includes(term));
  });

  const selectedChunks =
    matchedChunks.length > 0 ? matchedChunks.slice(0, 5) : KNOWLEDGE_DOCS.slice(0, 3);
  const contextText = selectedChunks.map((c) => `[${c.title}]: ${c.content}`).join("\n\n");
  const citations = selectedChunks.map((c) => c.title);

  // 3. Gemini Generation
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Return structured response using knowledge base context
    const text = selectedChunks.map((c) => c.content).join("\n");
    return {
      answer: `Based on Rupsa Sacco Policy:\n${text}${memberContextText ? `\n\nYour Account Status:\n${memberContextText}` : ""}`,
      blocked: false,
      citations,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const systemInstruction = `You are "Ask Rupsa", an AI Knowledge Assistant for Rupsa Sacco.
STRICT RULES:
1. Use ONLY the provided Rupsa Sacco knowledge base context and the member's account information to answer the user's question.
2. DO NOT perform external web searches, web scraping, or retrieve information outside the provided documents.
3. STRICTLY BLOCK and politely refuse any questions regarding politics, sexual topics, legal advice, external financial/crypto asset speculation, or company/competitor secrets.
4. Keep your answer professional, clear, accurate, and concise.`;

    const userPrompt = `Knowledge Base Context:
${contextText}

${memberContextText ? `Member Account Context:\n${memberContextText}\n` : ""}
Member Question: ${question}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: 0.2,
      },
    });

    const answer =
      response.text ||
      "I apologize, but I could not formulate an answer based on the knowledge base documents.";
    return {
      answer,
      blocked: false,
      citations,
    };
  } catch (err) {
    console.error("Gemini RAG error:", err);
    return {
      answer: `Here is the relevant information from Rupsa Sacco Knowledge Base:\n${selectedChunks.map((c) => c.content).join("\n")}`,
      blocked: false,
      citations,
    };
  }
}
