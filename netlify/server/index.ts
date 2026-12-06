import { Hono } from "hono";
import { cors } from "hono/cors";
import { getStore } from "@netlify/blobs";
import { nanoid } from "nanoid";
import type { Config } from "@netlify/server";
import {
  AI_MODEL,
  CAPS,
  DEMO_HINTS,
  FRIENDLY,
  MAX_PHOTO_BYTES,
  MAX_REACTION_BYTES,
  buildHintPrompt,
  buildRiddlePrompt,
  canServePhoto,
  checkAiCaps,
  cleanMemories,
  dayKey,
  hintCacheKey,
  hourKey,
  nextHintLevel,
  parseRiddles,
  sanitizeHint,
  validatePhoto,
  validateReaction,
  type Counter,
} from "./lib/features.ts";
import { isMockAiEnabled, mockComplete } from "./lib/mock-ai.ts";

const app = new Hono();

app.use("/*", cors());

interface Layer {
  question: string;
  hints?: string[];
  normalizedAnswers: string[];
}

export interface ReactionMeta {
  kind: "video" | "audio" | "text";
  contentType: string;
  size: number;
  text?: string;
  createdAt: string;
}

export interface Gift {
  id: string;
  senderToken: string;
  recipientToken: string;
  senderName: string;
  recipientName: string;
  themeId: string;
  layers: Layer[];
  payload: {
    message: string;
    giftCode?: string;
    giftLink?: string;
    giftLinkLabel?: string;
    imageKey?: string;
  };
  currentLayer: number;
  opened: boolean;
  createdAt: string;
  lastGuessAt?: string;
  guessCount: number;
  /** Hint texts revealed so far, per layer index. */
  revealedHints?: Record<string, string[]>;
  reaction?: ReactionMeta;
}

export const DEMO_GIFT_ID = "demo-gift-2026";

export function normalizeAnswer(answer: string): string {
  return answer
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

export function checkAnswer(input: string, acceptedAnswers: string[]): boolean {
  const normalizedInput = normalizeAnswer(input);
  if (!normalizedInput) return false;
  return acceptedAnswers.some((a) => normalizedInput === a);
}

const MAX_GUESSES_PER_MINUTE = 10;
const guessTracking = new Map<string, { count: number; windowStart: number }>();

export function checkRateLimit(giftId: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now();
  const tracking = guessTracking.get(giftId);

  if (!tracking) {
    guessTracking.set(giftId, { count: 1, windowStart: now });
    return { allowed: true };
  }

  if (now - tracking.windowStart > 60000) {
    guessTracking.set(giftId, { count: 1, windowStart: now });
    return { allowed: true };
  }

  if (tracking.count >= MAX_GUESSES_PER_MINUTE) {
    const retryAfter = Math.ceil((tracking.windowStart + 60000 - now) / 1000);
    return { allowed: false, retryAfter };
  }

  tracking.count++;
  return { allowed: true };
}

export function resetRateLimits() {
  guessTracking.clear();
}

export interface RecipientPayload {
  message: string;
  giftCode?: string;
  giftLink?: string;
  giftLinkLabel?: string;
  photoUrl?: string;
}

/** The gift contents as a recipient sees them. The raw blob key is never exposed. */
export function toRecipientPayload(gift: Gift): RecipientPayload {
  return {
    message: gift.payload.message,
    giftCode: gift.payload.giftCode,
    giftLink: gift.payload.giftLink,
    giftLinkLabel: gift.payload.giftLinkLabel,
    photoUrl: gift.payload.imageKey ? `/api/gifts/recipient/${gift.recipientToken}/photo` : undefined,
  };
}

export interface RecipientView {
  id: string;
  senderName: string;
  recipientName: string;
  themeId: string;
  totalLayers: number;
  currentLayer: number;
  opened: boolean;
  question: string | null;
  hints: string[] | null;
  hintsLeft: number;
  payload: RecipientPayload | null;
  reactionSent: boolean;
}

function revealedFor(gift: Gift, layer: number): string[] {
  return gift.revealedHints?.[String(layer)] ?? [];
}

/** Fields a recipient is allowed to see. Answers are never included. */
export function toRecipientView(gift: Gift): RecipientView {
  const layer = gift.opened ? undefined : gift.layers[gift.currentLayer];
  const revealed = layer ? revealedFor(gift, gift.currentLayer) : [];
  return {
    id: gift.id,
    senderName: gift.senderName,
    recipientName: gift.recipientName,
    themeId: gift.themeId,
    totalLayers: gift.layers.length,
    currentLayer: gift.currentLayer,
    opened: gift.opened,
    question: layer?.question ?? null,
    hints: layer ? revealed : null,
    hintsLeft: layer ? CAPS.hintsPerLayer - revealed.length : 0,
    payload: gift.opened ? toRecipientPayload(gift) : null,
    reactionSent: Boolean(gift.reaction),
  };
}

/** What a guess is allowed to reveal. Future answers are never included. */
export function toGuessResponse(gift: Gift, correct: boolean) {
  if (!correct) {
    return { correct: false as const };
  }
  if (gift.opened) {
    return { correct: true as const, opened: true as const, payload: toRecipientPayload(gift) };
  }
  const next = gift.layers[gift.currentLayer];
  return {
    correct: true as const,
    opened: false as const,
    currentLayer: gift.currentLayer,
    totalLayers: gift.layers.length,
    question: next?.question ?? null,
    hints: revealedFor(gift, gift.currentLayer),
    hintsLeft: CAPS.hintsPerLayer - revealedFor(gift, gift.currentLayer).length,
  };
}

// ---------- AI Gateway ----------
type ChatMessage = { role: "system" | "user"; content: string };
export type AiCompleter = (messages: ChatMessage[], opts: { maxTokens: number; json?: boolean }) => Promise<string>;

/**
 * Calls Netlify AI Gateway through the official OpenAI SDK. Inside Netlify compute
 * the gateway injects OPENAI_API_KEY and OPENAI_BASE_URL, which the SDK reads.
 */
const defaultCompleter: AiCompleter = async (messages, { maxTokens, json }) => {
  // Local demo recording only: AI_MOCK=1 under `netlify dev`. Never reachable from a request.
  if (isMockAiEnabled()) return mockComplete(messages, { json });
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI();
  const res = await client.chat.completions.create({
    model: AI_MODEL,
    messages,
    max_tokens: maxTokens,
    temperature: 0.8,
    ...(json ? { response_format: { type: "json_object" as const } } : {}),
  });
  return res.choices[0]?.message?.content ?? "";
};

let completer: AiCompleter = defaultCompleter;
export function setAiCompleter(fn: AiCompleter | null) {
  completer = fn ?? defaultCompleter;
}

async function readCounter(key: string): Promise<number> {
  const store = getAiStore();
  const c = (await store.get(key, { type: "json" })) as Counter | null;
  return c?.count ?? 0;
}

async function bumpCounter(key: string): Promise<void> {
  const store = getAiStore();
  const current = await readCounter(key);
  await store.setJSON(key, { count: current + 1 });
}

function clientIp(req: Request): string {
  return (
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

const VITE_DEV_ORIGIN = "http://127.0.0.1:5173";

async function proxyToFrontend(request: Request): Promise<Response> {
  const incoming = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("accept-encoding", "identity");
  const upstream = await fetch(`${VITE_DEV_ORIGIN}${incoming.pathname}${incoming.search}`, {
    method: request.method,
    headers,
    redirect: "manual",
  });
  const outHeaders = new Headers(upstream.headers);
  outHeaders.delete("content-encoding");
  outHeaders.delete("content-length");
  outHeaders.delete("transfer-encoding");
  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

// Every store uses strong consistency so a write is visible to the next request.
function getGiftsStore() {
  return getStore({ name: "gifts", consistency: "strong" });
}
function getImagesStore() {
  return getStore({ name: "images", consistency: "strong" });
}
function getAiStore() {
  return getStore({ name: "ai-usage", consistency: "strong" });
}
function getHintsStore() {
  return getStore({ name: "hints", consistency: "strong" });
}
function getReactionsStore() {
  return getStore({ name: "reactions", consistency: "strong" });
}

async function findGift(field: "recipientToken" | "senderToken", token: string): Promise<Gift | null> {
  if (!token) return null;
  const store = getGiftsStore();
  const list = await store.list();
  for (const item of list.blobs) {
    const gift = (await store.get(item.key, { type: "json" })) as Gift | null;
    if (gift && gift[field] === token) return gift;
  }
  return null;
}

/** Serve a blob with HTTP Range support (Safari needs ranges to play video). */
function rangeResponse(buffer: ArrayBuffer, contentType: string, rangeHeader: string | undefined, cache: string) {
  const total = buffer.byteLength;
  const base: Record<string, string> = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": cache,
  };
  const m = rangeHeader?.match(/bytes=(\d*)-(\d*)/);
  if (m && (m[1] || m[2])) {
    let start = m[1] ? parseInt(m[1], 10) : total - parseInt(m[2], 10);
    let end = m[1] && m[2] ? parseInt(m[2], 10) : total - 1;
    if (start < 0) start = 0;
    if (end >= total) end = total - 1;
    if (start > end || start >= total) {
      return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${total}` } });
    }
    return new Response(buffer.slice(start, end + 1), {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(buffer, { headers: { ...base, "Content-Length": String(total) } });
}

function processLayers(layers: { question: string; answers: string[]; hints?: string[] }[]): Layer[] {
  return layers.map((l) => ({
    question: String(l.question ?? "").slice(0, 300),
    hints: (l.hints || []).filter((h) => typeof h === "string" && h.trim()).slice(0, 1),
    normalizedAnswers: (l.answers || []).map((a) => normalizeAnswer(String(a))).filter(Boolean),
  }));
}

function cleanUrl(u: unknown): string | undefined {
  if (typeof u !== "string" || !u.trim()) return undefined;
  const s = u.trim();
  return /^https?:\/\//i.test(s) ? s.slice(0, 500) : `https://${s}`.slice(0, 500);
}

app.post("/api/gifts", async (c) => {
  try {
    const body = await c.req.json();
    const { senderName, recipientName, themeId, layers, payload } = body;

    if (!senderName || !recipientName || !layers || !payload?.message) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    if (layers.length < 1 || layers.length > 5) {
      return c.json({ error: "Must have 1-5 layers" }, 400);
    }

    const id = nanoid(12);
    const senderToken = nanoid(24);
    const recipientToken = nanoid(24);

    const processedLayers = processLayers(layers);

    if (processedLayers.some((l) => l.normalizedAnswers.length === 0)) {
      return c.json({ error: "Each layer must have at least one valid answer" }, 400);
    }

    const imageKey =
      typeof payload.imageKey === "string" && /^[A-Za-z0-9_-]{8,32}$/.test(payload.imageKey)
        ? payload.imageKey
        : undefined;

    const gift: Gift = {
      id,
      senderToken,
      recipientToken,
      senderName: String(senderName).slice(0, 80),
      recipientName: String(recipientName).slice(0, 80),
      themeId: themeId || "classic-holiday",
      layers: processedLayers,
      payload: {
        message: String(payload.message).slice(0, 4000),
        giftCode: payload.giftCode ? String(payload.giftCode).slice(0, 120) : undefined,
        giftLink: cleanUrl(payload.giftLink),
        giftLinkLabel: payload.giftLinkLabel ? String(payload.giftLinkLabel).slice(0, 80) : undefined,
        imageKey,
      },
      currentLayer: 0,
      opened: false,
      createdAt: new Date().toISOString(),
      guessCount: 0,
    };

    await getGiftsStore().setJSON(id, gift);

    return c.json({
      id,
      senderUrl: `/sender/${senderToken}`,
      recipientUrl: `/unwrap/${recipientToken}`,
    });
  } catch (error) {
    console.error("Error creating gift:", error);
    return c.json({ error: "Failed to create gift" }, 500);
  }
});

app.get("/api/gifts/recipient/:token", async (c) => {
  try {
    const gift = await findGift("recipientToken", c.req.param("token"));
    if (!gift) return c.json({ error: "Gift not found" }, 404);
    return c.json(toRecipientView(gift));
  } catch (error) {
    console.error("Error fetching gift:", error);
    return c.json({ error: "Failed to fetch gift" }, 500);
  }
});

app.post("/api/gifts/recipient/:token/guess", async (c) => {
  const token = c.req.param("token");

  try {
    const { answer } = await c.req.json();

    if (!answer || typeof answer !== "string") {
      return c.json({ error: "Answer required" }, 400);
    }

    const gift = await findGift("recipientToken", token);
    if (!gift) return c.json({ error: "Gift not found" }, 404);

    if (gift.opened) {
      return c.json({ error: "Gift already opened" }, 400);
    }

    const rateCheck = checkRateLimit(gift.id);
    if (!rateCheck.allowed) {
      return c.json({ error: "Too many guesses, please wait", retryAfter: rateCheck.retryAfter }, 429);
    }

    gift.guessCount++;
    gift.lastGuessAt = new Date().toISOString();

    const currentLayerAnswers = gift.layers[gift.currentLayer].normalizedAnswers;
    const isCorrect = checkAnswer(answer, currentLayerAnswers);

    if (isCorrect) {
      gift.currentLayer++;
      if (gift.currentLayer >= gift.layers.length) {
        gift.opened = true;
      }
    }
    await getGiftsStore().setJSON(gift.id, gift);
    return c.json(toGuessResponse(gift, isCorrect));
  } catch (error) {
    console.error("Error processing guess:", error);
    return c.json({ error: "Failed to process guess" }, 500);
  }
});

/**
 * Reveal the next hint for the layer the recipient is currently on.
 * Level 1 is vague, 2 clearer, 3 near-giveaway. Hints are cached per gift+layer+level.
 */
app.post("/api/gifts/recipient/:token/hint", async (c) => {
  try {
    const gift = await findGift("recipientToken", c.req.param("token"));
    if (!gift) return c.json({ error: "Gift not found" }, 404);
    if (gift.opened) return c.json({ error: "Gift already opened" }, 400);

    const layerIndex = gift.currentLayer;
    const layer = gift.layers[layerIndex];
    const revealed = revealedFor(gift, layerIndex);
    const level = nextHintLevel(revealed.length);

    if (level === null) {
      return c.json({ hints: revealed, hintsLeft: 0, done: true, message: FRIENDLY.hintsUsedUp });
    }

    let text: string | null = null;
    let source: "demo" | "cache" | "sender" | "ai" = "ai";

    if (gift.id === DEMO_GIFT_ID) {
      text = DEMO_HINTS[layerIndex]?.[level - 1] ?? null;
      source = "demo";
    }

    const cacheKey = hintCacheKey(gift.id, layerIndex, level);
    if (!text) {
      const cached = (await getHintsStore().get(cacheKey, { type: "json" })) as { text: string } | null;
      if (cached?.text) {
        text = cached.text;
        source = "cache";
      }
    }

    if (!text && level === 1 && layer.hints?.[0]?.trim()) {
      text = layer.hints[0].trim();
      source = "sender";
    }

    if (!text) {
      const globalCount = await readCounter(dayKey());
      const cap = checkAiCaps({ globalCount });
      if (!cap.allowed) {
        return c.json({ hints: revealed, hintsLeft: CAPS.hintsPerLayer - revealed.length, resting: true, message: FRIENDLY.hintsResting });
      }
      try {
        await bumpCounter(dayKey());
        const raw = await completer(buildHintPrompt(layer.question, layer.normalizedAnswers, level, revealed), {
          maxTokens: CAPS.hintMaxTokens,
        });
        text = sanitizeHint(raw, layer.normalizedAnswers, level);
        source = "ai";
      } catch (error) {
        console.error("AI hint failed:", error instanceof Error ? error.message : error);
        return c.json({ hints: revealed, hintsLeft: CAPS.hintsPerLayer - revealed.length, resting: true, message: FRIENDLY.hintsResting });
      }
    }

    // Belt and braces: nothing we send may contain the answer.
    text = sanitizeHint(text, layer.normalizedAnswers, level);
    if (source === "ai") await getHintsStore().setJSON(cacheKey, { text });

    const updated = [...revealed, text];
    gift.revealedHints = { ...(gift.revealedHints ?? {}), [String(layerIndex)]: updated };
    await getGiftsStore().setJSON(gift.id, gift);

    return c.json({ hints: updated, level, hintsLeft: CAPS.hintsPerLayer - updated.length });
  } catch (error) {
    console.error("Error generating hint:", error);
    return c.json({ hints: [], resting: true, message: FRIENDLY.hintsResting });
  }
});

/** Draft riddle + answer pairs from shared memories. The sender edits them before saving. */
app.post("/api/ai/riddles", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const memories = cleanMemories((body as { memories?: unknown }).memories);
    if (memories.length === 0) {
      return c.json({ error: "Add at least one shared memory" }, 400);
    }

    const ipKey = hourKey(clientIp(c.req.raw));
    const [globalCount, visitorCount] = await Promise.all([readCounter(dayKey()), readCounter(ipKey)]);
    const cap = checkAiCaps({ globalCount, visitorCount, visitorLimit: CAPS.riddlesPerIpPerHour });
    if (!cap.allowed) {
      return c.json({ riddles: [], capped: true, remaining: 0, message: FRIENDLY.riddleCap }, 429);
    }

    await Promise.all([bumpCounter(dayKey()), bumpCounter(ipKey)]);
    const remaining = CAPS.riddlesPerIpPerHour - visitorCount - 1;
    try {
      const raw = await completer(buildRiddlePrompt(memories), { maxTokens: CAPS.riddleMaxTokens, json: true });
      const riddles = parseRiddles(raw, memories.length);
      if (riddles.length === 0) {
        return c.json({ riddles: [], remaining, message: FRIENDLY.riddleError }, 502);
      }
      return c.json({ riddles, remaining });
    } catch (error) {
      console.error("AI riddles failed:", error instanceof Error ? error.message : error);
      return c.json({ riddles: [], remaining, message: FRIENDLY.riddleError }, 502);
    }
  } catch (error) {
    console.error("Error drafting riddles:", error);
    return c.json({ riddles: [], message: FRIENDLY.riddleError }, 500);
  }
});

app.get("/api/gifts/recipient/:token/photo", async (c) => {
  try {
    const gift = await findGift("recipientToken", c.req.param("token"));
    if (!gift || !gift.payload.imageKey) return c.json({ error: "Not found" }, 404);
    if (!canServePhoto(gift, "recipient")) return c.json({ error: "Unwrap every layer first" }, 403);
    return await servePhoto(gift.payload.imageKey);
  } catch (error) {
    console.error("Error fetching photo:", error);
    return c.json({ error: "Failed to fetch photo" }, 500);
  }
});

app.get("/api/gifts/sender/:token/photo", async (c) => {
  try {
    const gift = await findGift("senderToken", c.req.param("token"));
    if (!gift || !canServePhoto(gift, "sender")) return c.json({ error: "Not found" }, 404);
    return await servePhoto(gift.payload.imageKey!);
  } catch (error) {
    console.error("Error fetching photo:", error);
    return c.json({ error: "Failed to fetch photo" }, 500);
  }
});

async function servePhoto(key: string): Promise<Response> {
  const result = await getImagesStore().getWithMetadata(key, { type: "arrayBuffer" });
  if (!result || !result.data) return new Response(JSON.stringify({ error: "Image not found" }), { status: 404 });
  const contentType = (result.metadata as { contentType?: string })?.contentType || "image/jpeg";
  return new Response(result.data as ArrayBuffer, {
    headers: { "Content-Type": contentType, "Cache-Control": "private, max-age=3600" },
  });
}

/** Recipient sends a reaction (video selfie, voice clip or text) after the full reveal. */
app.post("/api/gifts/recipient/:token/reaction", async (c) => {
  try {
    const len = Number(c.req.header("content-length") || 0);
    if (len > MAX_REACTION_BYTES + 64 * 1024) {
      return c.json({ error: "Recording too large (max 5.5MB)" }, 413);
    }
    const gift = await findGift("recipientToken", c.req.param("token"));
    if (!gift) return c.json({ error: "Gift not found" }, 404);
    if (!gift.opened) return c.json({ error: "Unwrap the whole gift before sending a reaction" }, 403);

    const form = await c.req.formData();
    const kind = String(form.get("kind") ?? "");
    const file = form.get("file");
    const text = typeof form.get("text") === "string" ? (form.get("text") as string) : undefined;
    const blob = file && typeof file !== "string" ? (file as File) : null;

    const check = validateReaction(gift, {
      kind,
      contentType: blob?.type,
      size: blob?.size,
      text,
    });
    if (!check.ok) return c.json({ error: check.error }, check.status as 400);

    const store = getReactionsStore();
    const meta: ReactionMeta = {
      kind: check.kind,
      contentType: check.contentType,
      size: blob?.size ?? 0,
      createdAt: new Date().toISOString(),
    };
    if (check.kind === "text") {
      meta.text = text!.trim();
      await store.delete(gift.id);
    } else {
      await store.set(gift.id, await blob!.arrayBuffer(), { metadata: { contentType: check.contentType } });
    }
    gift.reaction = meta;
    await getGiftsStore().setJSON(gift.id, gift);
    return c.json({ ok: true, kind: meta.kind });
  } catch (error) {
    console.error("Error saving reaction:", error);
    return c.json({ error: "Failed to save reaction" }, 500);
  }
});

app.get("/api/gifts/sender/:token/reaction/media", async (c) => {
  try {
    const gift = await findGift("senderToken", c.req.param("token"));
    if (!gift || !gift.reaction || gift.reaction.kind === "text") return c.json({ error: "Not found" }, 404);
    const result = await getReactionsStore().getWithMetadata(gift.id, { type: "arrayBuffer" });
    if (!result || !result.data) return c.json({ error: "Not found" }, 404);
    const ct = (result.metadata as { contentType?: string })?.contentType || gift.reaction.contentType;
    return rangeResponse(result.data as ArrayBuffer, ct, c.req.header("range"), "private, no-store");
  } catch (error) {
    console.error("Error fetching reaction:", error);
    return c.json({ error: "Failed to fetch reaction" }, 500);
  }
});

export function toSenderView(gift: Gift) {
  return {
    id: gift.id,
    senderName: gift.senderName,
    recipientName: gift.recipientName,
    themeId: gift.themeId,
    totalLayers: gift.layers.length,
    currentLayer: gift.currentLayer,
    opened: gift.opened,
    createdAt: gift.createdAt,
    guessCount: gift.guessCount,
    recipientUrl: `/unwrap/${gift.recipientToken}`,
    layers: gift.layers.map((l, i) => ({
      question: l.question,
      hints: l.hints,
      hintsUsed: revealedFor(gift, i).length,
    })),
    payload: {
      message: gift.payload.message,
      giftCode: gift.payload.giftCode,
      giftLink: gift.payload.giftLink,
      giftLinkLabel: gift.payload.giftLinkLabel,
      photoUrl: gift.payload.imageKey ? `/api/gifts/sender/${gift.senderToken}/photo` : undefined,
    },
    reaction: gift.reaction
      ? {
          ...gift.reaction,
          mediaUrl:
            gift.reaction.kind === "text"
              ? undefined
              : `/api/gifts/sender/${gift.senderToken}/reaction/media?v=${encodeURIComponent(gift.reaction.createdAt)}`,
        }
      : null,
  };
}

app.get("/api/gifts/sender/:token", async (c) => {
  try {
    const gift = await findGift("senderToken", c.req.param("token"));
    if (!gift) return c.json({ error: "Gift not found" }, 404);
    return c.json(toSenderView(gift));
  } catch (error) {
    console.error("Error fetching gift:", error);
    return c.json({ error: "Failed to fetch gift" }, 500);
  }
});

app.put("/api/gifts/sender/:token", async (c) => {
  try {
    const body = await c.req.json();
    const gift = await findGift("senderToken", c.req.param("token"));
    if (!gift) return c.json({ error: "Gift not found" }, 404);
    if (gift.currentLayer > 0 || gift.opened) {
      return c.json({ error: "Cannot edit after recipient has started" }, 400);
    }

    if (body.senderName) gift.senderName = body.senderName;
    if (body.recipientName) gift.recipientName = body.recipientName;
    if (body.themeId) gift.themeId = body.themeId;
    if (body.payload) {
      const p = body.payload;
      gift.payload = {
        ...gift.payload,
        ...(p.message ? { message: String(p.message).slice(0, 4000) } : {}),
        ...(p.giftCode !== undefined ? { giftCode: p.giftCode || undefined } : {}),
        ...(p.giftLink !== undefined ? { giftLink: cleanUrl(p.giftLink) } : {}),
        ...(p.giftLinkLabel !== undefined ? { giftLinkLabel: p.giftLinkLabel || undefined } : {}),
      };
    }
    if (body.layers && Array.isArray(body.layers)) {
      gift.layers = processLayers(body.layers);
      gift.revealedHints = {};
    }

    await getGiftsStore().setJSON(gift.id, gift);
    return c.json({ success: true });
  } catch (error) {
    console.error("Error updating gift:", error);
    return c.json({ error: "Failed to update gift" }, 500);
  }
});

app.post("/api/images", async (c) => {
  try {
    const len = Number(c.req.header("content-length") || 0);
    if (len > MAX_PHOTO_BYTES + 64 * 1024) {
      return c.json({ error: "Image too large (max 5MB)" }, 413);
    }
    const formData = await c.req.formData();
    const file = formData.get("image");

    if (!file || typeof file === "string") {
      return c.json({ error: "No image provided" }, 400);
    }

    const buffer = await (file as File).arrayBuffer();
    const head = new Uint8Array(buffer.slice(0, 16)) as Uint8Array;
    const check = validatePhoto((file as File).type, buffer.byteLength, head);
    if (!check.ok) return c.json({ error: check.error }, check.status as 400);

    const imageKey = nanoid(16);
    await getImagesStore().set(imageKey, buffer, {
      metadata: { contentType: check.contentType },
    });

    return c.json({ imageKey });
  } catch (error) {
    console.error("Error uploading image:", error);
    return c.json({ error: "Failed to upload image" }, 500);
  }
});

export function buildDemoGift(): Gift {
  return {
    id: DEMO_GIFT_ID,
    senderToken: "demo-sender-token-secret",
    recipientToken: "demo-unwrap",
    senderName: "The Netlify Team",
    recipientName: "Hackathon Judge",
    themeId: "midnight-aurora",
    layers: [
      {
        question: "What holiday do we celebrate on December 25th?",
        hints: [],
        normalizedAnswers: ["christmas", "xmas"],
      },
      {
        question: "What do you hang on a fireplace for Santa to fill?",
        hints: [],
        normalizedAnswers: ["stocking", "stockings", "christmasstocking"],
      },
      {
        question: "What's the name of Santa's red-nosed reindeer?",
        hints: [],
        normalizedAnswers: ["rudolph"],
      },
    ],
    payload: {
      message:
        "🎄 Congratulations on unwrapping this demo gift!\n\nThis app was built for the Netlify Unwrapped hackathon using Netlify Server, Netlify Blobs and Netlify AI Gateway. All answer validation happens server-side to keep the surprise safe!\n\nHappy Holidays! 🎁",
      giftLink: "https://www.netlify.com/unwrapped/",
      giftLinkLabel: "See Netlify Unwrapped 🎁",
      giftCode: "SAMPLE-HOLIDAY-2026",
    },
    currentLayer: 0,
    opened: false,
    createdAt: new Date().toISOString(),
    guessCount: 0,
    revealedHints: {},
  };
}

app.post("/api/demo/seed", async (c) => {
  try {
    const demoGift = buildDemoGift();
    await getGiftsStore().setJSON(demoGift.id, demoGift);
    // Demo reactions are ephemeral: every reseed wipes the previous one.
    await getReactionsStore().delete(demoGift.id).catch(() => undefined);

    return c.json({
      success: true,
      recipientUrl: `/unwrap/${demoGift.recipientToken}`,
      senderUrl: `/sender/${demoGift.senderToken}`,
    });
  } catch (error) {
    console.error("Error seeding demo:", error);
    return c.json({ error: "Failed to seed demo" }, 500);
  }
});

app.get("/api/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

// netlify dev routes every non-static path to this server before the Vite
// dev server. Forward page and asset requests so the SPA can load locally.
app.all("*", async (c) => {
  const path = new URL(c.req.url).pathname;
  if (path === "/api" || path.startsWith("/api/")) {
    return c.json({ error: "Not found" }, 404);
  }
  if (process.env.NETLIFY_LOCAL === "true") {
    try {
      return await proxyToFrontend(c.req.raw);
    } catch (error) {
      console.error("Frontend proxy failed:", error);
      return c.text("Frontend dev server is not ready", 502);
    }
  }
  return c.text("Not Found", 404);
});

export default app;

export const config: Config = {
  path: "/api/*",
};
