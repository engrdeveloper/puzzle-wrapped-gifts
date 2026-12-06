import { Hono } from "hono";
import { cors } from "hono/cors";
import { getStore } from "@netlify/blobs";
import { nanoid } from "nanoid";
import type { Config } from "@netlify/server";

const app = new Hono();

app.use("/*", cors());

interface Layer {
  question: string;
  hints?: string[];
  normalizedAnswers: string[];
}

interface Gift {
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
    imageKey?: string;
  };
  currentLayer: number;
  opened: boolean;
  createdAt: string;
  lastGuessAt?: string;
  guessCount: number;
}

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

const RATE_LIMIT_MS = 1000;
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
  payload: Gift["payload"] | null;
}

/** Fields a recipient is allowed to see. Answers are never included. */
export function toRecipientView(gift: Gift): RecipientView {
  const layer = gift.opened ? undefined : gift.layers[gift.currentLayer];
  return {
    id: gift.id,
    senderName: gift.senderName,
    recipientName: gift.recipientName,
    themeId: gift.themeId,
    totalLayers: gift.layers.length,
    currentLayer: gift.currentLayer,
    opened: gift.opened,
    question: layer?.question ?? null,
    hints: layer?.hints ?? null,
    payload: gift.opened ? gift.payload : null,
  };
}

/** What a guess is allowed to reveal. Future answers are never included. */
export function toGuessResponse(gift: Gift, correct: boolean) {
  if (!correct) {
    return { correct: false as const };
  }
  if (gift.opened) {
    return { correct: true as const, opened: true as const, payload: gift.payload };
  }
  const next = gift.layers[gift.currentLayer];
  return {
    correct: true as const,
    opened: false as const,
    currentLayer: gift.currentLayer,
    totalLayers: gift.layers.length,
    question: next?.question ?? null,
    hints: next?.hints ?? null,
  };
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

async function getGiftsStore() {
  return getStore({ name: "gifts", consistency: "strong" });
}

async function getImagesStore() {
  return getStore({ name: "images", consistency: "strong" });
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

    const processedLayers: Layer[] = layers.map(
      (l: { question: string; answers: string[]; hints?: string[] }) => ({
        question: l.question,
        hints: l.hints || [],
        normalizedAnswers: l.answers.map(normalizeAnswer).filter(Boolean),
      })
    );

    if (processedLayers.some(l => l.normalizedAnswers.length === 0)) {
      return c.json({ error: "Each layer must have at least one valid answer" }, 400);
    }

    const gift: Gift = {
      id,
      senderToken,
      recipientToken,
      senderName,
      recipientName,
      themeId: themeId || "classic-holiday",
      layers: processedLayers,
      payload: {
        message: payload.message,
        giftCode: payload.giftCode,
        giftLink: payload.giftLink,
        imageKey: payload.imageKey,
      },
      currentLayer: 0,
      opened: false,
      createdAt: new Date().toISOString(),
      guessCount: 0,
    };

    const store = await getGiftsStore();
    await store.setJSON(id, gift);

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
  const token = c.req.param("token");

  try {
    const store = await getGiftsStore();
    const list = await store.list();

    for (const item of list.blobs) {
      const gift = (await store.get(item.key, { type: "json" })) as Gift | null;
      if (gift && gift.recipientToken === token) {
        return c.json(toRecipientView(gift));
      }
    }

    return c.json({ error: "Gift not found" }, 404);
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

    const store = await getGiftsStore();
    const list = await store.list();

    for (const item of list.blobs) {
      const gift = (await store.get(item.key, { type: "json" })) as Gift | null;
      if (gift && gift.recipientToken === token) {
        if (gift.opened) {
          return c.json({ error: "Gift already opened" }, 400);
        }

        const rateCheck = checkRateLimit(gift.id);
        if (!rateCheck.allowed) {
          return c.json(
            { error: "Too many guesses, please wait", retryAfter: rateCheck.retryAfter },
            429
          );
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
        await store.setJSON(gift.id, gift);
        return c.json(toGuessResponse(gift, isCorrect));
      }
    }

    return c.json({ error: "Gift not found" }, 404);
  } catch (error) {
    console.error("Error processing guess:", error);
    return c.json({ error: "Failed to process guess" }, 500);
  }
});

app.get("/api/gifts/sender/:token", async (c) => {
  const token = c.req.param("token");

  try {
    const store = await getGiftsStore();
    const list = await store.list();

    for (const item of list.blobs) {
      const gift = (await store.get(item.key, { type: "json" })) as Gift | null;
      if (gift && gift.senderToken === token) {
        return c.json({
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
          layers: gift.layers.map((l) => ({
            question: l.question,
            hints: l.hints,
          })),
          payload: gift.payload,
        });
      }
    }

    return c.json({ error: "Gift not found" }, 404);
  } catch (error) {
    console.error("Error fetching gift:", error);
    return c.json({ error: "Failed to fetch gift" }, 500);
  }
});

app.put("/api/gifts/sender/:token", async (c) => {
  const token = c.req.param("token");

  try {
    const body = await c.req.json();
    const store = await getGiftsStore();
    const list = await store.list();

    for (const item of list.blobs) {
      const gift = (await store.get(item.key, { type: "json" })) as Gift | null;
      if (gift && gift.senderToken === token) {
        if (gift.currentLayer > 0 || gift.opened) {
          return c.json({ error: "Cannot edit after recipient has started" }, 400);
        }

        if (body.senderName) gift.senderName = body.senderName;
        if (body.recipientName) gift.recipientName = body.recipientName;
        if (body.themeId) gift.themeId = body.themeId;
        if (body.payload) {
          gift.payload = { ...gift.payload, ...body.payload };
        }
        if (body.layers && Array.isArray(body.layers)) {
          gift.layers = body.layers.map(
            (l: { question: string; answers: string[]; hints?: string[] }) => ({
              question: l.question,
              hints: l.hints || [],
              normalizedAnswers: l.answers.map(normalizeAnswer).filter(Boolean),
            })
          );
        }

        await store.setJSON(gift.id, gift);
        return c.json({ success: true });
      }
    }

    return c.json({ error: "Gift not found" }, 404);
  } catch (error) {
    console.error("Error updating gift:", error);
    return c.json({ error: "Failed to update gift" }, 500);
  }
});

app.post("/api/images", async (c) => {
  try {
    const formData = await c.req.formData();
    const file = formData.get("image") as File | null;

    if (!file) {
      return c.json({ error: "No image provided" }, 400);
    }

    if (file.size > 5 * 1024 * 1024) {
      return c.json({ error: "Image too large (max 5MB)" }, 400);
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      return c.json({ error: "Invalid image type" }, 400);
    }

    const imageKey = nanoid(16);
    const store = await getImagesStore();
    const buffer = await file.arrayBuffer();

    await store.set(imageKey, buffer, {
      metadata: { contentType: file.type, originalName: file.name },
    });

    return c.json({ imageKey });
  } catch (error) {
    console.error("Error uploading image:", error);
    return c.json({ error: "Failed to upload image" }, 500);
  }
});

app.get("/api/images/:key", async (c) => {
  const key = c.req.param("key");

  try {
    const store = await getImagesStore();
    const result = await store.getWithMetadata(key);

    if (!result || !result.data) {
      return c.json({ error: "Image not found" }, 404);
    }

    const contentType =
      (result.metadata as { contentType?: string })?.contentType || "image/jpeg";
    const buffer = await result.data.arrayBuffer();

    return new Response(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000",
      },
    });
  } catch (error) {
    console.error("Error fetching image:", error);
    return c.json({ error: "Failed to fetch image" }, 500);
  }
});

app.post("/api/demo/seed", async (c) => {
  try {
    const store = await getGiftsStore();

    const demoGift: Gift = {
      id: "demo-gift-2026",
      senderToken: "demo-sender-token-secret",
      recipientToken: "demo-unwrap",
      senderName: "The Netlify Team",
      recipientName: "Hackathon Judge",
      themeId: "midnight-aurora",
      layers: [
        {
          question: "What holiday do we celebrate on December 25th?",
          hints: ["Think red and green..."],
          normalizedAnswers: ["christmas", "xmas"],
        },
        {
          question: "What do you hang on a fireplace for Santa to fill?",
          hints: ["It's usually knitted or fabric"],
          normalizedAnswers: ["stocking", "stockings", "christmasstocking"],
        },
        {
          question: "What's the name of Santa's red-nosed reindeer?",
          hints: ["His nose is very shiny"],
          normalizedAnswers: ["rudolph"],
        },
      ],
      payload: {
        message:
          "🎄 Congratulations on unwrapping this demo gift!\n\nThis app was built for the Netlify Unwrapped hackathon using Netlify Server as the backend. All answer validation happens server-side to keep the surprise safe!\n\nHappy Holidays! 🎁",
        giftLink: "https://www.netlify.com/unwrapped/",
      },
      currentLayer: 0,
      opened: false,
      createdAt: new Date().toISOString(),
      guessCount: 0,
    };

    await store.setJSON(demoGift.id, demoGift);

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
