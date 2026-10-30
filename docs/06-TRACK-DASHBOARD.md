# 06 - Track D: Developer Dashboard (`dashboard/`)

Owner: _assign_. Stack: Next.js 14 (App Router), TypeScript, Tailwind, `framer-motion`, `reactflow`, `viem`, a diff viewer (`react-diff-viewer-continued` or Monaco diff), `recharts` or `visx` for charts. The UI is a big part of how we get remembered. Spend real time on it, but build against the event contract and mocks from minute one.

## Principles

- Renders **only** from the SSE stream (`/events`) and bridge reads. Never imports agent code.
- Ships with a **mock event player** (`dashboard/mock/`) that replays a recorded run on a timer. UI work never waits for the agent, the prover or the chain.
- Every number and hash is clickable to its source: Sepolia tx on Etherscan, CID on the IPFS gateway, contract on Etherscan.
- Honest labels: `live`, `replay`, `baked`, `unverified`. Never show baked data as live.
- Dark theme first, high contrast, one accent colour for "verified", one for "regression". Respect `prefers-reduced-motion`.

## Screens

### 1. Run view (the main stage)

Layout: left rail, centre canvas, right inspector.

- **Execution tree (centre).** `reactflow` graph built from `node.created` and `node.updated`. Nodes: retrieve, V1 generate, score, critique, revise, V2, ..., prove, pin, submit. Edges animate as work flows. Node colour reflects status (running pulse, done, failed). Regression branches render in the warning colour with a "kept V1" marker.
- **Score ribbon (top).** Four axis bars plus the weighted total per version, animating V1 -> V2 -> V3 (a small radar chart per version is a good flourish). Show the gain as `+N` with a count-up.
- **Inspector (right).** Click any node to see: prompt hash, model id, duration, raw output (collapsed), scores.
- **Memory panel (left).** Lists inherited entries from `memory.retrieved` with tier badge and confidence meter, split into Lessons and Avoid. Hover shows the hypothesis.

### 2. Diff view

Side-by-side V1 -> V2 -> V3 with a version scrubber. Changelog bullets pinned alongside, each linked to the critique finding that caused it (match by `finding` index if available). Toggle unified or split.

### 3. Proof and chain panel

A vertical stepper per improvement: `proving -> proof ready -> pinned (CID) -> tx pending -> verified on-chain -> reward paid`. Show proving time, proof size, verifier address, tx hash, block, reward in ETH. Failures show the revert reason in plain words.

### 4. Memory graph (differentiator)

`reactflow` or a force graph of all registry entries by task signature: node size by confidence, ring colour by tier, dashed edges for `supersedes`, red nodes for contradicted or negative memory. Click an entry for its audit trail: author, CID, scores, evidence timeline, tier promotions, royalty paid.

### 5. A/B experiment (the headline slide)

Two columns, "Agent B without memory" and "Agent B with inherited memory", for the sibling task. Show V1 scores per axis, the delta, the proven-delta badge (links to the proof tx), and the exact entries that were inherited. A confidence-over-time chart for those entries sits below. This screen should be screenshot-worthy and be the last thing shown in the demo.

### 6. Chain log

Live table of `ImprovementRecorded`, `EvidencePosted`, `RewardPaid` with CIDs, authors, timestamps, and filters. A small header strip shows agent wallet balances, escrow balance, and total rewards paid.

## Components checklist

`RunCanvas`, `ScoreRibbon`, `RadarMini`, `NodeInspector`, `MemoryPanel`, `DiffViewer`, `ChangelogList`, `ProofStepper`, `MemoryGraph`, `ExperimentCompare`, `ChainLogTable`, `HashChip` (copy and link), `StatusBadge`, `LiveBadge`.

## Data layer

- `useEventStream(runId?)` hook: SSE with auto-reconnect, buffers into a reducer keyed by run, exposes derived tree, scores, diffs and chain state.
- `bridge` client for `/memory`, `/entry/:cid`, `/health`.
- `viem` public client on Sepolia for direct log reads as a fallback if the bridge stream is down.
- A run picker lists runs from `shared/baked/` plus live ones.

## Look and feel

- Distinct visual identity (not a default admin template). Suggested: deep ink background, a restrained grid, monospace for hashes and code, a clean sans for UI, a single electric accent for verified state, subtle glow on verified nodes.
- Motion tells the story: nodes appear in order, edges draw, scores count up, the proof stepper ticks. Keep durations short.
- Make the landing page a crisp one-screen explanation with a "Watch a run" button that starts the replay. Judges will often see this first.
- Responsive down to laptop projector sizes. Test at 1280x720.

## Definition of done

1. Replay of a baked run animates the full tree, scores, diffs, proof stepper and chain log with no backend.
2. Live mode connects to the bridge SSE and renders a real run.
3. Memory graph and A/B screens render from `seed.json` and `experiment.json`.
4. No console errors, all hashes link out correctly, Lighthouse accessibility check passes basic contrast.
5. Deployed (Vercel or similar) with `NEXT_PUBLIC_BRIDGE_URL` and a baked-replay default, so a public demo link works even if the live bridge is down.
