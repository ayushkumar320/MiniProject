import "server-only";
// Generate MCQs from lecture slides. Gemini first, Groq as fallback; whichever key is set.
// Plain fetch to each provider's REST API — no SDKs needed for one JSON call.
import { inflateRawSync } from "node:zlib";
import { z } from "zod";
import { quizQuestionSchema, type QuizQuestion } from "@stc/core";
import { UserError } from "@/lib/action";

const MAX_CHARS = 60_000; // ~15k tokens of slide text; plenty for one lecture deck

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
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}

async function groq(text: string): Promise<string> {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: text }], response_format: { type: "json_object" }, temperature: 0.4,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`Groq ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (await r.json()).choices?.[0]?.message?.content ?? "";
}

export const aiConfigured = () => !!(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);

export async function generateQuestions(material: string, count: number): Promise<QuizQuestion[]> {
  const providers = [process.env.GEMINI_API_KEY && gemini, process.env.GROQ_API_KEY && groq].filter(Boolean) as ((t: string) => Promise<string>)[];
  if (!providers.length) throw new UserError("AI isn't set up: add GEMINI_API_KEY or GROQ_API_KEY to .env.");
  const text = prompt(material.slice(0, MAX_CHARS), count);
  for (const call of providers) {
    try {
      // Model output is untrusted: validate every question, keep the valid ones.
      const parsed = z.object({ questions: z.array(z.unknown()) }).parse(JSON.parse(await call(text)));
      const qs = parsed.questions.flatMap((q) => {
        const r = quizQuestionSchema.safeParse(q);
        return r.success ? [r.data] : [];
      });
      if (qs.length) return qs.slice(0, count);
    } catch (e) {
      console.error("quiz generation failed, trying next provider:", e);
    }
  }
  throw new UserError("Couldn't generate questions from that file. Try again, or write them by hand.");
}
