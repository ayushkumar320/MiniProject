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

/** Worth retrying on another model: name rejected (retired/unknown), quota used up, or model overloaded (5xx). A bad key is not. */
class TryNextModel extends ProviderError {}

async function post(provider: string, url: string, headers: Record<string, string>, body: unknown) {
  const r = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(45_000), // per model; a slow one falls through to the next
  });
  if (r.ok) return r.json();
  const text = await r.text();
  console.error(`${provider} ${r.status}: ${text.slice(0, 500)}`);
  const missing = r.status === 404 || /model.*(not found|does not exist|decommissioned|not supported)/i.test(text);
  const msg = reason(provider, missing ? 404 : r.status, text);
  throw new (missing || r.status === 429 || r.status >= 500 ? TryNextModel : ProviderError)(msg);
}

/**
 * Try the configured model, then the built-in default, then the best model the provider lists for this key.
 * Model names get retired over time; this keeps quiz generation working without a redeploy.
 */
async function withModels(
  provider: string, configured: string | undefined, defaults: string[],
  discover: () => Promise<string[]>, call: (model: string) => Promise<string>,
) {
  const tried: string[] = [];
  let last = "";
  const attempt = async (model: string | undefined): Promise<string | null> => {
    if (!model || tried.includes(model) || tried.length >= 6) return null;
    tried.push(model);
    try {
      return await call(model);
    } catch (e) {
      const slow = e instanceof Error && e.name === "TimeoutError";
      if (!(e instanceof TryNextModel) && !slow) throw e;
      last = slow ? `${provider}: took too long to respond` : (e as Error).message;
      return null;
    }
  };
  for (const m of [configured, ...defaults]) {
    const out = await attempt(m);
    if (out !== null) return out;
  }
  for (const m of await discover().catch(() => [])) {
    const out = await attempt(m);
    if (out !== null) return out;
  }
  throw new ProviderError(`${last || `${provider}: no model worked`} (tried ${tried.join(", ")})`);
}

const geminiKey = () => ({ "x-goog-api-key": env("GEMINI_API_KEY")! });

async function gemini(text: string): Promise<string> {
  return withModels("Gemini", env("GEMINI_MODEL"), ["gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash"],
    async () => {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: geminiKey(), signal: AbortSignal.timeout(15_000) });
      const { models = [] } = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
      // Newest general-purpose "flash" text model the key can call.
      return models
        .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /flash/.test(m.name) && !/(image|tts|audio|live|embed|vision|lite|preview|exp)/.test(m.name))
        .map((m) => m.name.replace(/^models\//, ""))
        .sort().reverse().slice(0, 3);
    },
    async (model) => {
      const j = await post("Gemini", `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, geminiKey(),
        { contents: [{ parts: [{ text }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } });
      return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    });
}

const groqKey = () => ({ authorization: `Bearer ${env("GROQ_API_KEY")}` });

async function groq(text: string): Promise<string> {
  return withModels("Groq", env("GROQ_MODEL"), ["llama-3.3-70b-versatile"],
    async () => {
      const r = await fetch("https://api.groq.com/openai/v1/models", { headers: groqKey(), signal: AbortSignal.timeout(15_000) });
      const ids = ((await r.json()) as { data?: { id: string; active?: boolean }[] }).data
        ?.filter((m) => m.active !== false && !/(whisper|guard|tts|vision|prompt|embed)/i.test(m.id)).map((m) => m.id) ?? [];
      // Prefer the larger general chat models.
      const ranked = [/gpt-oss-120b/, /llama.*70b/, /gpt-oss/, /llama/].map((re) => ids.find((id) => re.test(id)));
      return [...new Set([...ranked, ...ids].filter((id): id is string => !!id))].slice(0, 3);
    },
    async (model) => {
      const j = await post("Groq", "https://api.groq.com/openai/v1/chat/completions", groqKey(),
        { model, messages: [{ role: "user", content: text }], response_format: { type: "json_object" }, temperature: 0.4 });
      return j.choices?.[0]?.message?.content ?? "";
    });
}

export const aiConfigured = () => !!(env("GEMINI_API_KEY") || env("GROQ_API_KEY"));

/**
 * Send one prompt to each configured provider in turn (Gemini, then Groq) and return the first answer
 * that `pick` accepts. Model output is untrusted: `pick` validates the parsed JSON and returns null to reject it.
 */
export async function askAI<T>(text: string, pick: (json: unknown) => T | null, failMsg: string): Promise<T> {
  const providers: [string, (t: string) => Promise<string>][] = [];
  if (env("GEMINI_API_KEY")) providers.push(["Gemini", gemini]);
  if (env("GROQ_API_KEY")) providers.push(["Groq", groq]);
  if (!providers.length) throw new UserError("AI isn't set up: add GEMINI_API_KEY or GROQ_API_KEY to the server environment.");
  const failures: string[] = [];
  for (const [name, call] of providers) {
    try {
      const out = pick(JSON.parse(await call(text)));
      if (out !== null) return out;
      failures.push(`${name}: returned an unusable answer`);
    } catch (e) {
      console.error(`AI request via ${name} failed, trying next provider:`, e);
      failures.push(
        e instanceof ProviderError ? e.message
          : e instanceof Error && e.name === "TimeoutError" ? `${name}: took too long to respond`
          : `${name}: gave an unreadable answer`,
      );
    }
  }
  throw new UserError(`${failMsg} ${failures.join("; ")}.`);
}

/** Valid MCQs from a model reply shaped {"questions":[...]}; null when none survive validation. */
export function pickQuestions(json: unknown, count: number): QuizQuestion[] | null {
  const parsed = z.object({ questions: z.array(z.unknown()) }).safeParse(json);
  if (!parsed.success) return null;
  const qs = parsed.data.questions.flatMap((q) => {
    const r = quizQuestionSchema.safeParse(q);
    return r.success ? [r.data] : [];
  });
  return qs.length ? qs.slice(0, count) : null;
}

export async function generateQuestions(material: string, count: number): Promise<QuizQuestion[]> {
  return askAI(prompt(material.slice(0, MAX_CHARS), count), (j) => pickQuestions(j, count),
    "Couldn't generate questions. You can still write them by hand.");
}
