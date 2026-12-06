# Puzzle Wrapped 🎁

**Wrap digital gifts in puzzle layers – only the right answers unwrap the surprise.**

Built for the [Netlify Unwrapped](https://www.netlify.com/unwrapped/) hackathon, Week 1 theme "Gifting".

## Demo

A 157-second voiceover walkthrough, recorded on the live site with real AI: [docs/demo/puzzle-wrapped-demo.mp4](docs/demo/puzzle-wrapped-demo.mp4). Oliver writes a gift for Emma — a love story across London, Paris and Santorini. Shared memories become riddles through Netlify AI Gateway, he adds a love note, a photo and a gift link ("A coffee date on me ☕"), she unwraps layer by layer (using a hint when she gets stuck), and her video reaction lands back on his dashboard. Live app: https://puzzle-wrapped.netlify.app

(Recorded against the production site with real AI Gateway calls — no mocks. The café photo and reaction clip are AI-generated samples, and the gift code is a sample. Background music is an original synthesized piano bed.)

## Features

- **Puzzle-wrapped gifts**: Create digital gifts hidden behind 1-5 layers of riddles
- **6 stunning themes**: Classic Holiday, Midnight Aurora, Candy Cane, Nordic Minimal, Neon Arcade, Botanical Garden
- **Secure server-side validation**: Answers and payloads never reach the client until earned
- **Rate limiting**: Prevents brute-force guessing
- **No accounts required**: Unguessable URLs for sharing
- **Mobile-first responsive design**: Works beautifully on all devices
- **Accessibility**: Reduced motion support, proper ARIA labels, keyboard navigation
- **Real-time progress tracking**: Sender can see recipient's progress
- **✨ AI riddle writer (new)**: Type a few shared memories and AI drafts emotional riddle + answer pairs you can edit before saving. Writing riddles by hand still works exactly as before.
- **💡 AI hints (new)**: Stuck? "Need a hint?" reveals up to 3 progressively clearer hints for the current layer (vague → clearer → near-giveaway). Hints are generated server-side, checked so they never contain the answer, and cached so repeat clicks cost nothing.
- **🎁 Rich gift reveal (new)**: The hidden gift holds a heartfelt message, a photo (served only after the last layer), and a gift link with a label and optional code ("A coffee on me ☕").
- **🎥 Reactions sent back (new)**: After the reveal the recipient can record a 15-second video selfie, a voice clip, or a text note. It appears only on the sender's private dashboard.

## Netlify primitives used

| Primitive | What it does here |
|-----------|-------------------|
| **Netlify Server** | Hono backend in `netlify/server/index.ts`: checks every guess, gates the gift, photo and reactions, enforces rate limits and AI cost caps |
| **Netlify Blobs** | Stores gifts, photos, cached hints, AI usage counters and reactions, all with `consistency: "strong"` |
| **Netlify AI Gateway** | Writes riddles and hints with `gpt-4.1-mini` through the official OpenAI SDK. The gateway injects `OPENAI_API_KEY` / `OPENAI_BASE_URL`, so there are no keys in the code |

### AI cost caps

The Free plan has a hard monthly credit limit, so AI use is capped server-side and always fails soft:

- 3 AI riddle drafts per visitor IP per hour
- 3 hints per layer (the sender's own hint, if any, is used as hint 1 for free)
- 150 AI calls per day across the whole site
- Output capped at 400 tokens for riddles and 80 for hints
- The demo gift uses pre-written hints (no AI cost)

When a cap is hit or the AI errors, the sender is told to write riddles by hand and the hint button says hints are resting.

## How Netlify Server is Used

**All answer validation and gift state management happens on Netlify Server**, a long-running Node.js backend. This ensures:
- Answers are never exposed to the client before they're correctly guessed
- The gift payload (message, images, codes) stays hidden until all layers are unwrapped
- Rate limiting persists across requests using in-memory state
- Database connections (Netlify Blobs) are pooled efficiently

The server is built with [Hono](https://hono.dev/) and runs at `netlify/server/index.ts`.

## Tech Stack

- **Frontend**: React 18, React Router, Tailwind CSS
- **Backend**: Netlify Server (Hono)
- **Storage**: Netlify Blobs
- **Build**: Vite, TypeScript
- **Testing**: Vitest (unit), Playwright (E2E)

## Local Development

### Prerequisites

- Node.js 24+ (Netlify Server requires it)
- Netlify CLI 27.17.0+

### Setup

```bash
# Install dependencies
npm install

# Install Playwright browsers (for E2E tests)
npx playwright install

# Node 24 is required. With nvm:
# nvm use 24

# Start local dev server (frontend + Netlify Server)
npx netlify dev

# The app will be available at http://localhost:8888
```

`netlify dev` serves the Vite app and the Netlify Server together. If `dist/` is left over from a previous `npm run build`, delete it before starting dev so the dev server is not confused with the production files. The demo link `/unwrap/demo-unwrap` resets itself on each visit.

### Seed Demo Gift

To create a demo gift for testing:

```bash
curl -X POST http://localhost:8888/api/demo/seed
```

Opening http://localhost:8888/unwrap/demo-unwrap also seeds that demo gift, then resets it so judges always start on the first layer.

## Running Tests

### Unit Tests

```bash
npm test
```

### E2E Tests

```bash
# Make sure netlify dev is running, or let Playwright start it
npm run test:e2e
```

## Deployment

### Prerequisites

1. Create a Netlify account at [netlify.com](https://netlify.com)
2. Install Netlify CLI: `npm install -g netlify-cli`
3. Generate a Personal Access Token at [app.netlify.com/user/applications#personal-access-tokens](https://app.netlify.com/user/applications#personal-access-tokens)

### Deploy Commands

Run these from the repo root. `sites:create` links the new project to this folder. `deploy --build` runs `npm run build`, then publishes `dist` and the Netlify Server in `netlify/server`. The build uses Node.js 24 (`NODE_VERSION` in `netlify.toml`), which Netlify Server requires.

```bash
export NETLIFY_AUTH_TOKEN=your_personal_access_token

npx netlify sites:create --name puzzle-wrapped-your-unique-name --auth "$NETLIFY_AUTH_TOKEN"

npx netlify deploy --build --prod --auth "$NETLIFY_AUTH_TOKEN"
```

`NETLIFY_AUTH_TOKEN` alone is also read by the CLI if you omit `--auth`. Pick a site name that is not already taken. Do not commit `.netlify/` (it contains the site link).

### Environment Variables

No environment variables are required. Netlify Blobs and AI Gateway are configured automatically (AI Gateway needs at least one production deploy before it activates).

For recording demos locally without spending AI credits, start `AI_MOCK=1 npx netlify dev`. The mock only activates under `netlify dev` (it also requires `NETLIFY_LOCAL=true`) and can never be enabled by a request. Do not set `AI_MOCK` on the deployed site.

## Project Structure

```
├── netlify/
│   └── server/
│       ├── index.ts      # Netlify Server backend (Hono)
│       └── lib/          # Caps, hint/riddle logic, gating rules, local AI mock
├── src/
│   ├── components/       # React components
│   ├── pages/            # Route pages
│   ├── themes.ts         # Theme definitions
│   └── main.tsx          # App entry point
├── tests/
│   ├── unit/             # Vitest unit tests
│   └── e2e/              # Playwright E2E tests
├── netlify.toml          # Netlify configuration
└── package.json
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/gifts` | Create a new gift |
| GET | `/api/gifts/recipient/:token` | Get gift for recipient (no answers/payload until earned) |
| POST | `/api/gifts/recipient/:token/guess` | Submit an answer guess |
| GET | `/api/gifts/sender/:token` | Get full gift data for sender |
| PUT | `/api/gifts/sender/:token` | Update gift (before opened) |
| POST | `/api/images` | Upload a photo (JPEG/PNG/GIF/WebP, max 5MB, magic-byte checked) |
| GET | `/api/gifts/recipient/:token/photo` | Gift photo, 403 until every layer is unwrapped |
| GET | `/api/gifts/sender/:token/photo` | Gift photo for the sender |
| POST | `/api/ai/riddles` | Draft riddles from shared memories (AI Gateway, capped) |
| POST | `/api/gifts/recipient/:token/hint` | Next hint for the current layer (max 3) |
| POST | `/api/gifts/recipient/:token/reaction` | Send a video, voice or text reaction (only after unwrap, max 5.5MB) |
| GET | `/api/gifts/sender/:token/reaction/media` | Reaction video/audio for the sender (supports Range for Safari) |
| POST | `/api/demo/seed` | Seed demo gift |
| GET | `/api/health` | Health check |

## Security

- Answers are normalized (lowercase, no accents/spaces) and stored server-side
- Recipient token only returns current question, never answers or future layers
- Payload is only returned after all layers are correctly answered
- Rate limiting: 10 guesses per minute per gift
- Sender token is separate from recipient token
- The photo, reaction upload and reaction playback are all gated server-side (photo after full unwrap; reactions viewable only with the sender token)
- Hints are only generated for the layer the recipient is on, never include the gift contents in the prompt, and are filtered so they never contain an accepted answer

## License

MIT
