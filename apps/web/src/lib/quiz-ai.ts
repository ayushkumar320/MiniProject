import "server-only";
// Generate MCQs from lecture slides. Gemini first, Groq as fallback; whichever key is set.
// Plain fetch to each provider's REST API — no SDKs needed for one JSON call.
import { inflateRawSync } from "node:zlib";
import { z } from "zod";
import { quizQuestionSchema, type QuizQuestion } from "@stc/core";
import { UserError } from "@/lib/action";

const MAX_CHARS = 60_000; // ~15k tokens of slide text; plenty for one lecture deck

/** Env value with stray whitespace/quotes removed (a common copy-paste slip in hosting dashboards). */
const env = (k: string) => process.env[k]?.trim().replace(/^["']|["']$/g, "") || undefined;

class ProviderError extends Error {}
/** Turn an HTTP failure into a reason a teacher (or whoever set up the key) can act on. */
function reason(provider: string, status: number, body: string) {
  const b = body.toLowerCase();
  if (status === 429 || b.includes("quota") || b.includes("rate limit")) return `${provider}: usage limit reached, try again in a minute`;
  if (status === 401 || status === 403 || b.includes("api key not valid") || b.includes("invalid api key") || b.includes("api_key_invalid"))
    return `${provider}: API key rejected, check it in the server settings`;
  if (status === 404) return `${provider}: model not found, check the model name setting`;
  if (status === 413 || b.includes("too large") || b.includes("context length")) return `${provider}: slides too long for this model`;
  if (status >= 500) return `${provider}: service is having problems, try again shortly`;
  return `${provider}: request failed (${status})`;
}

/** Minimal ZIP reader (a .pptx is a ZIP): returns name → bytes for entries matching `want`. */
function unzip(buf: Buffer, want: (name: string) => boolean) {
  const out = new Map<string, Buffer>();
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new UserError("That file isn't a valid .pptx.");
  let p = buf.readUInt32LE(eocd + 16); // central directory offset
  const count = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extra = buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extra;
    if (!want(name)) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    out.set(name, method === 8 ? inflateRawSync(raw) : raw);
  }
  return out;
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Slide text in slide order, one block per slide (speaker notes included — they often hold the substance). */
export function pptxText(buf: Buffer) {
  const files = unzip(buf, (n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n));
  const num = (n: string) => Number(n.match(/(\d+)\.xml$/)![1]);
  const text = (xml: Buffer) =>
    xml.toString("utf8").split(/<\/a:p>/).map((para) => decode([...para.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(""))).filter(Boolean).join("\n");
  const slides = [...files.keys()].filter((n) => n.includes("/slides/")).sort((a, b) => num(a) - num(b));
  return slides
    .map((n) => {
      const notes = files.get(`ppt/notesSlides/notesSlide${num(n)}.xml`);
      return `Slide ${num(n)}:\n${text(files.get(n)!)}${notes ? `\nNotes: ${text(notes)}` : ""}`;
    })
    .join("\n\n");
}

const prompt = (material: string, count: number) => `You write quizzes for a college class. From the lecture material below, write exactly ${count} multiple-choice questions that check understanding of the key ideas (not trivia like slide titles).
Rules: 4 options each, exactly one correct, plausible distractors, vary the position of the correct option, each question under 200 characters, each option under 100 characters.
Respond with only JSON: {"questions":[{"prompt":"...","options":["...","...","...","..."],"answer":<0-based index of the correct option>}]}

Lecture material:
"""
${material}
"""`;

async function gemini(text: string): Promise<string> {
  const model = env("GEMINI_MODEL") ?? "gemini-2.5-flash";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY")! },
    body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) {
    const body = await r.text();
    console.error(`Gemini ${r.status}: ${body.slice(0, 500)}`);
    throw new ProviderError(reason("Gemini", r.status, body));
  }
  const j = await r.json();
  return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}

async function groq(text: string): Promise<string> {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env("GROQ_API_KEY")}` },
    body: JSON.stringify({
      model: env("GROQ_MODEL") ?? "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: text }], response_format: { type: "json_object" }, temperature: 0.4,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) {
    const body = await r.text();
    console.error(`Groq ${r.status}: ${body.slice(0, 500)}`);
    throw new ProviderError(reason("Groq", r.status, body));
  }
  return (await r.json()).choices?.[0]?.message?.content ?? "";
}

export const aiConfigured = () => !!(env("GEMINI_API_KEY") || env("GROQ_API_KEY"));

export async function generateQuestions(material: string, count: number): Promise<QuizQuestion[]> {
  const providers: [string, (t: string) => Promise<string>][] = [];
  if (env("GEMINI_API_KEY")) providers.push(["Gemini", gemini]);
  if (env("GROQ_API_KEY")) providers.push(["Groq", groq]);
  if (!providers.length) throw new UserError("AI isn't set up: add GEMINI_API_KEY or GROQ_API_KEY to the server environment.");
  const text = prompt(material.slice(0, MAX_CHARS), count);
  const failures: string[] = [];
  for (const [name, call] of providers) {
    try {
      // Model output is untrusted: validate every question, keep the valid ones.
      const parsed = z.object({ questions: z.array(z.unknown()) }).parse(JSON.parse(await call(text)));
      const qs = parsed.questions.flatMap((q) => {
        const r = quizQuestionSchema.safeParse(q);
        return r.success ? [r.data] : [];
      });
      if (qs.length) return qs.slice(0, count);
      failures.push(`${name}: returned no usable questions`);
    } catch (e) {
      console.error(`quiz generation via ${name} failed, trying next provider:`, e);
      failures.push(
        e instanceof ProviderError ? e.message
          : e instanceof Error && e.name === "TimeoutError" ? `${name}: took too long to respond`
          : `${name}: gave an unreadable answer`,
      );
    }
  }
  throw new UserError(`Couldn't generate questions. ${failures.join("; ")}. You can still write them by hand.`);
}
