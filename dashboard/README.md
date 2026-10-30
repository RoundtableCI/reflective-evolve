# Reflections dashboard (Track D)

Next.js frontend for the architecture in [docs/01](../docs/01-ARCHITECTURE.md), built to the contract in [docs/02](../docs/02-INTERFACES.md). It renders only from the event stream and bridge reads, and never imports agent code.

## Run

```
npm install
npm run dev          # http://localhost:3100
```

Works with no backend. It ships with one recorded agent run and three sample runs, all of which replay on a timer.

| Command | Does |
|---|---|
| `npm test` | Reducer, score and diff tests |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `node mock/generate.mjs` | Rebuilds `mock/baked.json` (needs Python on PATH) |
| `node scripts/mock-bridge.mjs [events.jsonl ...]` | Local stand-in for the bridge on :8787. Pass `runs/<run_id>/events.jsonl` paths to replay real agent runs instead of a baked one |

## Live mode

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_BRIDGE_URL`. A **Connect live** button then appears in the dock. Every `NEXT_PUBLIC_` value reaches the browser, so never put a keyed RPC URL there. An HTTPS deploy needs an HTTPS bridge.

The stream must send unnamed `data:` lines. `EventSource.onmessage` silently misses events sent with an `event:` name.

## Replacing the sample data

The Compare screen and the landing's last beat read the real result from `shared/baked/experiment.json` and `shared/baked/memory_seed.json`, so they are never sample data. They read "measured, not proven" until `proven.tx` is set.

Everything else in `mock/` is synthetic and renders as `baked`, with no links on its hashes. To use a recorded run, add it to `baked.json` with `"provenance": "replay"`. It then renders as `replay`, and real hashes link out.

## Where things are

| Path | Holds |
|---|---|
| `lib/events.ts` | The event contract |
| `lib/runState.ts` | Pure reducer from events to UI state |
| `lib/store.tsx` | Replay, live SSE, run provider |
| `lib/runLayout.ts` | Groups a run into version columns around the mirror line |
| `lib/water.ts` | Landing water: wave simulation plus a small WebGL shader. Falls back to a static reflection without WebGL or under reduced motion |
| `components/Story.tsx`, `app/styles/story.css` | The landing: one fixed stage where scroll plays each beat in place |
| `lib/flood.ts`, `components/Flood.tsx` | The water transition out of the landing page. Provider sits in the root layout so it survives the route change |
| `app/(landing)` | Landing page, the only place with Lenis |
| `app/(app)` | The six screens |

## Third-party libraries

Next.js, React, Tailwind CSS, `framer-motion`, `lenis`, `viem`. Fonts: Redaction, IBM Plex Sans, IBM Plex Mono via Fontsource.
