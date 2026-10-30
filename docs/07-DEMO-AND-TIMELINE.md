# 07 - Demo and Timeline

Hackathon window: 24 hours from kickoff on 30 Oct 2026. Five people. Times below are hours from kickoff.

## Roles

| Person | Primary | Backup |
|---|---|---|
| 1 | Track A: Agent engine | Experiment runner |
| 2 | Track B: ZK | Hash helper, Foundry test |
| 3 | Track C: Contracts, Bridge | Seed script |
| 4 | Track D: Dashboard | Replay and mock player |
| 5 | Integration, tasks and harness, README, demo video | Floats to wherever we are blocked |

Everyone makes their own commits on their track.

## Timeline

| Hours | Goal | Exit check |
|---|---|---|
| 0-1 | Repo scaffold, env, interfaces read and agreed, `shared/` schemas, accounts for Featherless, Pinata, Sepolia RPC, faucets claimed | Everyone can run hello-world on their track |
| 1-6 | **Vertical slice with stubs.** A: loop with one task and the harness. B: first EZKL proof + hash helper. C: registry/escrow compiled and tested with a mock verifier, bridge `/pin`. D: layout + mock event player | **Hour 6 gate:** ZK delivers `Verifier.sol`, instance layout, one baked valid proof. If not, invoke the fallback ladder |
| 6-12 | **Real integration.** Agent emits events and calls bridge. Real verifier deployed on Sepolia. Proof submitted from the agent. Dashboard live on the real stream | **Hour 12 gate:** one end-to-end run ending in a confirmed Sepolia tx and a reward |
| 12-17 | Memory: retrieval, negative memory, evidence posting, tiers. Seed script. Sibling task for Agent B. Dashboard: diff view, proof stepper, memory graph | Agent B with memory runs and cites inherited entries |
| 17-20 | A/B experiment, bake artifacts, A/B screen, chain log, polish | `experiment.json` exists and shows a real gain |
| 20-22 | Bug bash, offline replay, deploy dashboard, verify contracts on Etherscan, README finalised, architecture diagram | Cold-start rehearsal works from a clean clone |
| 22-24 | Record the video (under 3 min), final rehearsal, submit. Freeze `main` at hour 23 except for fixes | Submission form done early |

If we are behind at any gate: cut D5 (royalties), then D4 (graph), then reduce tasks to one. Never cut the end-to-end chain flow or the A/B demo.

## Demo script (under 3 minutes)

1. **0:00 Hook (15 s).** "AI agents grade themselves and forget what they learn. We make improvement provable and memory shared."
2. **0:15 Agent A run (50 s).** Start the run on the dashboard. Narrate the tree: generate, score, critique by a different model, revise. Show the diff and the score ribbon going up.
3. **1:05 Proof and chain (40 s).** Proof stepper: proving, CID pinned, Sepolia tx verified, reward paid. Click through to Etherscan and the IPFS gateway.
4. **1:45 Memory (20 s).** Show the memory graph: A's entry, tiers, and a regression stored as "avoid".
5. **2:05 Agent B (45 s).** The A/B screen. B without memory misses edge cases. B with memory scores higher on V1 and the delta is proven on-chain. Point at the inherited entries.
6. **2:50 Close (10 s).** "Verifiable self-improvement, shared memory that earns trust. Open source, MIT."

Say the honest limits once, briefly, in the video or Q&A: the proof covers the comparison over committed scores, and the harness image digest is published for re-running.

## Fallbacks (decide now, not at hour 22)

| Risk | Fallback |
|---|---|
| Featherless slow or rate limited | Replay recorded LLM outputs from `shared/baked/llm_cache/` |
| EZKL proving too slow or flaky | Use pre-generated proofs per transition |
| Verifier too big or too costly on Sepolia | Smaller circuit, or deploy verifier on a cheaper testnet and say so |
| Sepolia RPC or faucet trouble | Backup RPC URL, spare funded wallets, local Anvil fork for rehearsal |
| Pinata gateway slow | Second gateway, local cache, baked entries |
| Venue wifi bad | Everything runs with `OFFLINE=1`. Record the video early as insurance |

## Submission checklist

- [ ] Public repo with clean commits from all five members
- [ ] README: problem statement, architecture diagram, setup instructions, deployed addresses
- [ ] Contracts source-verified on Sepolia, addresses in README
- [ ] Live dashboard link (replay default) and bridge reachable, or video under 3 minutes
- [ ] `shared/baked/` artifacts committed (small files only)
- [ ] `.env.example` present, no secrets in history
- [ ] Original code written during the hackathon, third-party libraries listed in README
- [ ] Team roster and Discord contact verified
