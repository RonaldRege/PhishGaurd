// Shared by the extension (service worker) and the evaluation script.
export const DEFAULTS = {
  endpoint: "http://localhost:11434/api/chat", // Ollama
  model: "llama3.1",
};

const SYSTEM_PROMPT = `You are a phishing detection assistant. You will be given a piece of text (an email, text message, or web page excerpt). Decide whether it is a phishing or scam attempt.

Common phishing signals:
- Urgency or threats ("act now", "account suspended", "within 24 hours")
- Fear, or an implied problem the reader may not actually have
- Impersonation of a bank, delivery company, employer, government agency or well-known brand
- Requests for passwords, card numbers, SSNs, gift cards, or payment
- Unexpected prizes, refunds, or financial rewards
- Generic greetings and suspicious links
Ordinary messages (receipts, newsletters, meeting notes, personal chat) with none of these signals are legitimate.

Respond ONLY with JSON in this exact shape:
{"verdict": "phishing" or "legitimate", "confidence": number from 0 to 1, "reasons": ["short reason", "..."]}`;

export function buildMessages(text) {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `Text to analyze:\n"""\n${text.slice(0, 4000)}\n"""` },
  ];
}

// Tolerant parser: Llama sometimes wraps JSON in prose or code fences.
export function parseVerdict(raw) {
  const match = String(raw).match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Model did not return JSON");
  const obj = JSON.parse(match[0]);
  const verdict = String(obj.verdict || "").toLowerCase();
  if (verdict !== "phishing" && verdict !== "legitimate") {
    throw new Error(`Unexpected verdict: ${obj.verdict}`);
  }
  const confidence = Math.min(1, Math.max(0, Number(obj.confidence) || 0));
  const reasons = Array.isArray(obj.reasons) ? obj.reasons.map(String).slice(0, 5) : [];
  return { verdict, confidence, reasons };
}

export async function classify(text, opts = {}) {
  const { endpoint, model } = { ...DEFAULTS, ...opts };
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: buildMessages(text),
      stream: false,
      format: "json",
      options: { temperature: 0 },
    }),
  });
  if (!res.ok) throw new Error(`LLM server returned ${res.status}`);
  const data = await res.json();
  return parseVerdict(data.message?.content ?? "");
}
