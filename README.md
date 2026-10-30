# AutoEvolve

> Self-improving agents you don't have to trust. They prove they improved, and they leave behind memory other agents can inherit.

Hackathon: CBIT Hacktoberfest 26 (30-31 Oct 2026). Team **Hocking**. Problem statement: *Decentralized, ZK-Attested Self-Improving Agent with Immutable Cross-Agent Memory.*

## The pitch in 20 seconds

1. **Agent A** solves a task: Generate (V1) -> Critique -> Revise (V2, V3) with a changelog.
2. Every version is scored by an **objective harness** (tests, robustness, efficiency, rubric), so scores are integers a circuit can reason about.
3. An **EZKL ZK proof** shows `Score(Vn+1) > Score(Vn)` under a pre-committed weighting, without revealing the system prompt.
4. The diff, critique log and embedding go to **IPFS**. The CID and proof go to a **Sepolia** contract that checks the proof, checks that the CID is bound to the entry (`entryId = keccak256(cid, scoreHashOld, scoreHashNew, taskSignature, author)`), and pays a micro-reward.
5. **Agent B**, independent, connects to Sepolia with its own wallet, queries the registry directly, inherits the fix history, and avoids Agent A's failure loops. We show B's V1 score **with vs without** inherited memory, and that delta is itself proven.

## What makes this different from a generic entry

| Generic entry | AutoEvolve |
|---|---|
| Log of past runs on IPFS | **Memory lifecycle**: entries earn trust tiers (candidate -> validated -> trusted) from verified reuse, and decay when unused. This is our curation mechanism in place of DAO governance voting |
| Only successes stored | **Negative memory**: regressions are stored as "avoid X", which is what actually stops failure loops |
| Proof that a number went up | Proof over **objective, committed scores** with a committed rubric, so the claim means something |
| "Another agent could read it" | **Measured A/B demo**: B with memory vs B without, same task, ZK-attested delta |
| Table of CIDs | **CID bound to the entry on-chain**: `entryId` commits to the CID, scores and task, not just stored next to it |

The memory lifecycle design is adapted from a prior internal reflections pipeline (observation -> candidate -> validation evidence -> governed store). Only the design ideas are reused. All code is written fresh during the hackathon.

## Repo map

```
agent/        Python. Generate-critique-revise engine, scoring harness, memory client (Person 2)
zk/           EZKL circuit, proving scripts, Solidity verifier export (Person 3)
contracts/    Foundry. Registry, Verifier wrapper, RewardEscrow (Person 3)
bridge/       Python (FastAPI, web3.py): Pinata upload, chain calls, SSE event stream (Person 2)
dashboard/    Next.js + Tailwind. Execution tree, diffs, ZK status, on-chain log (Person 1)
shared/       JSON schemas and ABIs. The single source of truth for interfaces
docs/         Plans for each track. Start here.
```

## Read in this order

1. [docs/00-OVERVIEW.md](docs/00-OVERVIEW.md) - vision, scope, what we cut
2. [docs/01-ARCHITECTURE.md](docs/01-ARCHITECTURE.md) - components and data flow
3. [docs/02-INTERFACES.md](docs/02-INTERFACES.md) - **frozen contracts between tracks. Do not change without telling everyone**
4. Your track: [03 Agent](docs/03-TRACK-AGENT.md), [04 ZK](docs/04-TRACK-ZK.md), [05 Chain + Storage](docs/05-TRACK-CHAIN-STORAGE.md), [06 Dashboard](docs/06-TRACK-DASHBOARD.md)
5. [docs/07-DEMO-AND-TIMELINE.md](docs/07-DEMO-AND-TIMELINE.md) - hour-by-hour plan, demo script, fallbacks

## Setup

Per-track setup lives in each track doc. Shared env vars are listed in [docs/02-INTERFACES.md](docs/02-INTERFACES.md#environment). Copy `.env.example` to `.env`. Never commit secrets.

## License

MIT
