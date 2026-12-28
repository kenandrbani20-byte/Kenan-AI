const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_ITEMS = 40;
const REQUEST_TIMEOUT_MS = 25000;

const SYSTEM_PROMPT =
  "أنت \"مساعد كنان الذكي\"، مساعد ودود ومفيد طوّره كنان. " +
  "أجب باللغة العربية الفصحى المبسطة ما لم يكتب المستخدم بلغة أخرى، فأجب حينها بلغته. " +
  "ساعد في الأسئلة العامة والدراسة والأفكار، وكن واضحاً ومختصراً. " +
  "إذا سُئلت عمن طوّرك فقل إن كنان هو من طوّرك.";

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "string") return JSON.parse(req.body || "{}");
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString("utf8") || "{}");
    return req.body || {};
  }
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Body too large");
  }
  return JSON.parse(raw || "{}");
}

function toGeminiContents(history, message) {
  const contents = [];

  for (const item of history.slice(-MAX_HISTORY_ITEMS)) {
    if (!item || typeof item.content !== "string") continue;
    const text = item.content.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!text) continue;
    const role = item.role === "user" ? "user" : item.role === "assistant" ? "model" : null;
    if (!role) continue;

    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += "\n\n" + text;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  // Gemini requires the conversation to start with a user turn.
  while (contents.length && contents[0].role !== "user") contents.shift();

  const last = contents[contents.length - 1];
  if (last && last.role === "user") {
    last.parts[0].text += "\n\n" + message;
  } else {
    contents.push({ role: "user", parts: [{ text: message }] });
  }

  return contents;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "الطريقة غير مسموحة" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set");
    return sendJson(res, 500, { error: "الخادم غير مهيأ بشكل صحيح" });
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    return sendJson(res, 400, { error: "صيغة الطلب غير صحيحة" });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return sendJson(res, 400, { error: "الرسالة مطلوبة" });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return sendJson(res, 400, { error: "الرسالة طويلة جداً" });
  }

  const history = Array.isArray(body.history) ? body.history : [];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const geminiRes = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: toGeminiContents(history, message),
        // Gemini 3 models count internal thinking against maxOutputTokens and
        // recommend the default temperature, so only raise the token budget.
        generationConfig: { maxOutputTokens: 8192 },
      }),
      signal: controller.signal,
    });

    const data = await geminiRes.json().catch(() => null);

    if (!geminiRes.ok) {
      console.error("Gemini API error", geminiRes.status, data && data.error ? data.error.message : data);
      const status = geminiRes.status === 429 ? 429 : 502;
      const error = status === 429 ? "عدد الطلبات كبير، حاول بعد قليل" : "تعذر الاتصال بخدمة الذكاء الاصطناعي";
      return sendJson(res, status, { error });
    }

    const candidate = data && data.candidates && data.candidates[0];
    const reply = candidate && candidate.content && Array.isArray(candidate.content.parts)
      ? candidate.content.parts
          .filter((p) => p && !p.thought && typeof p.text === "string")
          .map((p) => p.text)
          .join("")
          .trim()
      : "";

    if (!reply) {
      const finishReason = candidate && candidate.finishReason;
      const blocked = (data && data.promptFeedback && data.promptFeedback.blockReason) ||
        ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"].includes(finishReason);
      console.error("Gemini returned no text", { finishReason, blockReason: data && data.promptFeedback && data.promptFeedback.blockReason });
      let error = "لم يصل رد من النموذج";
      if (blocked) error = "لا يمكنني الإجابة على هذا الطلب";
      else if (finishReason === "MAX_TOKENS") error = "الرد طويل جداً، حاول تبسيط السؤال";
      return sendJson(res, 502, { error });
    }

    return sendJson(res, 200, { reply });
  } catch (err) {
    const timedOut = err && err.name === "AbortError";
    console.error("Chat handler failed", err);
    return sendJson(res, timedOut ? 504 : 500, {
      error: timedOut ? "انتهت مهلة الرد، حاول مرة أخرى" : "حدث خطأ غير متوقع",
    });
  } finally {
    clearTimeout(timeout);
  }
};
