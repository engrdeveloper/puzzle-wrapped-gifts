/**
 * Pure logic for the v2 features (AI riddles + hints, photo gating, reactions).
 * Kept free of Netlify runtime imports so it can be unit tested directly.
 */

// ---------- Cost caps (Free plan has a hard 300 credit/month limit) ----------
export const CAPS = {
  /** AI riddle drafts per visitor IP per hour. */
  riddlesPerIpPerHour: 3,
  /** Hints per layer (level 1 vague -> 3 near-giveaway). */
  hintsPerLayer: 3,
  /** Global AI calls per UTC day, across the whole site. */
  globalAiPerDay: 150,
  riddleMaxTokens: 400,
  hintMaxTokens: 80,
  maxMemories: 5,
  maxMemoryChars: 200,
} as const;

export const AI_MODEL = "gpt-4.1-mini";

export interface Counter {
  count: number;
}

export function dayKey(now: Date = new Date()): string {
  return `daily-${now.toISOString().slice(0, 10)}`;
}

export function hourKey(ip: string, now: Date = new Date()): string {
  return `riddles-${hashString(ip)}-${now.toISOString().slice(0, 13)}`;
}

/** Small non-cryptographic hash so raw IPs are never stored. */
export function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export type CapResult = { allowed: true } | { allowed: false; reason: "global" | "visitor" | "layer" };

/** Decide whether an AI call may happen given current counters. */
export function checkAiCaps(opts: {
  globalCount: number;
  visitorCount?: number;
  visitorLimit?: number;
}): CapResult {
  if (opts.globalCount >= CAPS.globalAiPerDay) return { allowed: false, reason: "global" };
  if (
    opts.visitorCount !== undefined &&
    opts.visitorLimit !== undefined &&
    opts.visitorCount >= opts.visitorLimit
  ) {
    return { allowed: false, reason: "visitor" };
  }
  return { allowed: true };
}

export const FRIENDLY = {
  riddleCap:
    "The riddle elf needs a rest. You can write your riddles by hand for now, or try AI again in an hour.",
  riddleError: "The AI couldn't write riddles just now. Your manual riddles still work, so write them yourself or try again in a moment.",
  hintsResting: "Hints are resting for now. Trust your memories, you've got this!",
  hintsUsedUp: "That's every hint for this layer. You're so close!",
};

// ---------- Hints ----------
export function nextHintLevel(revealed: number): number | null {
  if (revealed >= CAPS.hintsPerLayer) return null;
  return revealed + 1;
}

export function hintCacheKey(giftId: string, layer: number, level: number): string {
  return `hint-${giftId}-${layer}-${level}`;
}

const LEVEL_GUIDE: Record<number, string> = {
  1: "Hint level 1 of 3: very vague, a gentle nudge about the theme or feeling only.",
  2: "Hint level 2 of 3: clearer, point to the context (place, time, or category).",
  3: "Hint level 3 of 3: almost a giveaway (e.g. first letter, letter count, or a strong clue), but still do not state it.",
};

export function buildHintPrompt(question: string, answers: string[], level: number, previous: string[]) {
  return [
    {
      role: "system" as const,
      content:
        "You write warm, playful hints for a personal riddle gift. Reply with ONE short sentence (max 20 words). NEVER write the answer or any accepted answer, not even partially spelled out except a first letter at level 3.",
    },
    {
      role: "user" as const,
      content: `Riddle: ${question}\nSecret answer (never reveal): ${answers.join(" / ")}\n${LEVEL_GUIDE[level]}\n${
        previous.length ? `Earlier hints (be clearer than these): ${previous.join(" | ")}` : ""
      }`,
    },
  ];
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** True if the hint text contains any accepted answer (normalized, >= 3 chars). */
export function hintLeaksAnswer(hint: string, normalizedAnswers: string[]): boolean {
  const h = normalize(hint);
  return normalizedAnswers.some((a) => a.length >= 3 && h.includes(a));
}

/** Safe fallback hint that never contains the answer. */
export function fallbackHint(normalizedAnswers: string[], level: number): string {
  const a = normalizedAnswers[0] ?? "";
  if (level >= 3 && a) return `It starts with "${a[0].toUpperCase()}" and has ${a.length} letters or digits.`;
  if (level === 2 && a) return `The answer is ${a.length} characters long. Think about the moment, not the details.`;
  return "Close your eyes and think back to that moment together.";
}

/** Make sure whatever we send can never contain the answer. */
export function sanitizeHint(raw: string, normalizedAnswers: string[], level: number): string {
  const text = (raw || "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!text || hintLeaksAnswer(text, normalizedAnswers)) return fallbackHint(normalizedAnswers, level);
  return text;
}

/** Pre-written hints for the demo gift (no AI cost). */
export const DEMO_HINTS: string[][] = [
  ["It's the coziest day of winter.", "Families open presents that morning.", "It starts with C and rhymes with 'kiss-mas'."],
  ["It hangs on the fireplace.", "It's shaped like a giant sock.", "It starts with S: a Christmas st_____g."],
  ["One of Santa's reindeer.", "He led the sleigh one foggy night.", "His nose glows red. R-u-d-..."],
];

// ---------- AI riddle drafts ----------
export interface RiddleDraft {
  question: string;
  answers: string[];
  hint: string;
}

export function cleanMemories(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((m): m is string => typeof m === "string")
    .map((m) => m.replace(/\s+/g, " ").trim().slice(0, CAPS.maxMemoryChars))
    .filter(Boolean)
    .slice(0, CAPS.maxMemories);
}

export function buildRiddlePrompt(memories: string[]) {
  return [
    {
      role: "system" as const,
      content:
        'You turn shared memories into short, warm, emotional riddles for a gift. Return JSON: {"riddles":[{"question":string,"answers":[string],"hint":string}]}. One riddle per memory. Each answer is 1-3 words the recipient would type (add 1-2 spelling variants). The question must not contain the answer. Keep questions under 30 words.',
    },
    { role: "user" as const, content: memories.map((m, i) => `${i + 1}. ${m}`).join("\n") },
  ];
}

/** Validate/clean whatever the model returned. */
export function parseRiddles(raw: string, max: number = CAPS.maxMemories): RiddleDraft[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return [];
    try {
      data = JSON.parse(m[0]);
    } catch {
      return [];
    }
  }
  const list = (data as { riddles?: unknown })?.riddles;
  if (!Array.isArray(list)) return [];
  const out: RiddleDraft[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const q = String((r as Record<string, unknown>).question ?? "").trim().slice(0, 300);
    const answersRaw = (r as Record<string, unknown>).answers;
    const answers = (Array.isArray(answersRaw) ? answersRaw : [answersRaw])
      .map((a) => String(a ?? "").trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 4);
    const hint = String((r as Record<string, unknown>).hint ?? "").trim().slice(0, 200);
    if (!q || answers.length === 0) continue;
    out.push({ question: q, answers, hint });
    if (out.length >= max) break;
  }
  return out;
}

// ---------- Photos ----------
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

/** Sniff the real file type from magic bytes so a renamed file can't sneak in. */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

export type PhotoCheck = { ok: true; contentType: string } | { ok: false; status: number; error: string };

export function validatePhoto(declaredType: string, size: number, head: Uint8Array): PhotoCheck {
  if (size <= 0) return { ok: false, status: 400, error: "Empty image" };
  if (size > MAX_PHOTO_BYTES) return { ok: false, status: 413, error: "Image too large (max 5MB)" };
  if (!PHOTO_TYPES.includes(declaredType)) return { ok: false, status: 415, error: "Only JPEG, PNG, GIF or WebP images" };
  const sniffed = sniffImageType(head);
  if (!sniffed) return { ok: false, status: 415, error: "That file doesn't look like an image" };
  return { ok: true, contentType: sniffed };
}

/** Photo may be served to a recipient only once the whole gift is unwrapped. */
export function canServePhoto(gift: { opened: boolean; payload: { imageKey?: string } }, role: "sender" | "recipient"): boolean {
  if (!gift.payload.imageKey) return false;
  if (role === "sender") return true;
  return gift.opened === true;
}

// ---------- Reactions ----------
export const MAX_REACTION_BYTES = 5.5 * 1024 * 1024; // Netlify request bodies are capped near 6MB
export const MAX_REACTION_TEXT = 1000;
export const REACTION_TYPES: Record<"video" | "audio", string[]> = {
  video: ["video/webm", "video/mp4"],
  audio: ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg"],
};

export function baseMime(type: string): string {
  return (type || "").split(";")[0].trim().toLowerCase();
}

export type ReactionCheck =
  | { ok: true; kind: "video" | "audio" | "text"; contentType: string }
  | { ok: false; status: number; error: string };

export function validateReaction(
  gift: { opened: boolean },
  input: { kind: string; contentType?: string; size?: number; text?: string }
): ReactionCheck {
  if (!gift.opened) return { ok: false, status: 403, error: "Unwrap the whole gift before sending a reaction" };
  if (input.kind === "text") {
    const t = (input.text ?? "").trim();
    if (!t) return { ok: false, status: 400, error: "Write a little note first" };
    if (t.length > MAX_REACTION_TEXT) return { ok: false, status: 413, error: "Note too long (max 1000 characters)" };
    return { ok: true, kind: "text", contentType: "text/plain" };
  }
  if (input.kind !== "video" && input.kind !== "audio") return { ok: false, status: 400, error: "Unknown reaction type" };
  const size = input.size ?? 0;
  if (size <= 0) return { ok: false, status: 400, error: "Empty recording" };
  if (size > MAX_REACTION_BYTES) return { ok: false, status: 413, error: "Recording too large (max 5.5MB)" };
  const ct = baseMime(input.contentType ?? "");
  if (!REACTION_TYPES[input.kind].includes(ct)) return { ok: false, status: 415, error: "Unsupported recording format" };
  return { ok: true, kind: input.kind, contentType: ct };
}
