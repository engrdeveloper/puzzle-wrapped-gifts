# Puzzle Wrapped 🎁

**Wrap digital gifts in puzzle layers – only the right answers unwrap the surprise.**

Built for the [Netlify Unwrapped](https://www.netlify.com/unwrapped/) hackathon, Week 1 theme "Gifting".

## Demo

A 93-second voiceover walkthrough: [docs/demo/puzzle-wrapped-demo.mp4](docs/demo/puzzle-wrapped-demo.mp4). Live app: https://puzzle-wrapped.netlify.app

## Features

- **Puzzle-wrapped gifts**: Create digital gifts hidden behind 1-5 layers of riddles
- **6 stunning themes**: Classic Holiday, Midnight Aurora, Candy Cane, Nordic Minimal, Neon Arcade, Botanical Garden
- **Secure server-side validation**: Answers and payloads never reach the client until earned
- **Rate limiting**: Prevents brute-force guessing
- **No accounts required**: Unguessable URLs for sharing
- **Mobile-first responsive design**: Works beautifully on all devices
- **Accessibility**: Reduced motion support, proper ARIA labels, keyboard navigation
- **Real-time progress tracking**: Sender can see recipient's progress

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

No environment variables are required for basic deployment. The app uses Netlify Blobs which are automatically configured.

## Project Structure

```
├── netlify/
│   └── server/
│       └── index.ts      # Netlify Server backend (Hono)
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
| POST | `/api/images` | Upload an image |
| GET | `/api/images/:key` | Get uploaded image |
| POST | `/api/demo/seed` | Seed demo gift |
| GET | `/api/health` | Health check |

## Security

- Answers are normalized (lowercase, no accents/spaces) and stored server-side
- Recipient token only returns current question, never answers or future layers
- Payload is only returned after all layers are correctly answered
- Rate limiting: 10 guesses per minute per gift
- Sender token is separate from recipient token

## License

MIT
