/**
 * Local-only fake AI used to record demos without spending credits.
 * Active ONLY when the server process has AI_MOCK=1 AND runs under `netlify dev`
 * (NETLIFY_LOCAL=true). It can never be switched on by a request.
 */
type Msg = { role: string; content: string };

export function isMockAiEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.AI_MOCK === "1" && env.NETLIFY_LOCAL === "true";
}

const RIDDLES = [
  {
    match: /rain|caf|met|rooftop/i,
    riddle: {
      question: "Rain on the glass, one umbrella too few, and a stranger who offered half a table. Where did our story begin?",
      answers: ["rooftop cafe", "the rooftop cafe", "rooftop"],
      hint: "Look up, higher than the street.",
    },
    hints: [
      "Look up: it was higher than the street, with the whole city below.",
      "There was chai, fairy lights and terrible Wi-Fi, all above the traffic.",
      "It starts with R and sits on top of a building: a ______ café.",
    ],
  },
  {
    match: /samosa|joke|bite/i,
    riddle: {
      question: "Whenever one of us promises \"just a small bite\", what does the other always answer, word for word?",
      answers: ["one more samosa", "1 more samosa"],
      hint: "It's crispy, triangular and never just one.",
    },
    hints: [
      "Think of the snack we can never stop at just one of.",
      "It's crispy, triangular and comes with green chutney.",
      "Three words: \"One more s______\".",
    ],
  },
  {
    match: /song|road|hunza|trip|sing/i,
    riddle: {
      question: "Seven hours of mountain roads to Hunza and one song we sang so loud the car shook. Which song was it?",
      answers: ["bohemian rhapsody", "bohemian"],
      hint: "Is this the real life? Is this just fantasy?",
    },
    hints: [
      "Remember the operatic bit we always got wrong?",
      "Queen, 1975, and six minutes of pure drama.",
      "\"Is this the real life? Is this just fantasy?\" Starts with B.",
    ],
  },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mockComplete(messages: Msg[], opts: { json?: boolean }): Promise<string> {
  await sleep(1100 + Math.floor(Math.random() * 400));
  const user = messages.find((m) => m.role === "user")?.content ?? "";
  if (opts.json) {
    const lines = user.split("\n").map((l) => l.replace(/^\d+\.\s*/, "")).filter(Boolean);
    const riddles = lines.map((line, i) => (RIDDLES.find((r) => r.match.test(line)) ?? RIDDLES[i % RIDDLES.length]).riddle);
    return JSON.stringify({ riddles });
  }
  const riddleLine = user.split("\n")[0] ?? "";
  const level = Number(user.match(/level (\d) of 3/)?.[1] ?? 1);
  const entry = RIDDLES.find((r) => r.match.test(riddleLine));
  return entry?.hints[level - 1] ?? "Close your eyes and think back to that day together.";
}
