import type { InheritedEntry, NodeStatus, Role, RunEvent, Scores, Tier } from "./events";
import { normaliseTier } from "./format";

export interface RunNode {
  id: string;
  parentId: string | null;
  role: Role | "retrieve";
  version: string;
  label: string;
  status: NodeStatus;
  scores?: Scores;
  total?: number;
  durationMs?: number;
}

export interface Diff {
  from: string;
  to: string;
  unifiedDiff: string;
  changelog: string[];
}

export const PROOF_STEPS = ["Proving", "Proof ready", "Pinned", "Tx pending", "Verified on-chain", "Reward paid"] as const;

export interface Proof {
  from: string;
  to: string;
  // Index into PROOF_STEPS of the last step reached.
  step: number;
  failed: boolean;
  proofHash?: string;
  provingMs?: number;
  verifiedLocally?: boolean;
  entryId?: string;
  cid?: string;
  gatewayUrl?: string;
  tx?: string;
  block?: number;
  etherscanUrl?: string;
  rewardWei?: string;
  tier?: Tier;
}

export interface Regression {
  from: string;
  to: string;
  reason: string;
  entryId: string;
}

export interface RunState {
  id: string;
  agentId: string;
  task: string;
  memoryEnabled: boolean;
  phase: "idle" | "running" | "finished";
  memory: InheritedEntry[];
  tokenBudget: number;
  nodes: Record<string, RunNode>;
  order: string[];
  diffs: Diff[];
  proofs: Proof[];
  regressions: Regression[];
  finalVersion?: string;
  totalGain?: number;
}

export const emptyRun = (id: string): RunState => ({
  id,
  agentId: "",
  task: "",
  memoryEnabled: false,
  phase: "idle",
  memory: [],
  tokenBudget: 0,
  nodes: {},
  order: [],
  diffs: [],
  proofs: [],
  regressions: [],
});

const updateProof = (state: RunState, match: (proof: Proof) => boolean, change: (proof: Proof) => Proof): RunState => {
  let index = -1;
  state.proofs.forEach((proof, i) => {
    if (match(proof)) index = i;
  });
  if (index < 0) return state;
  const proofs = state.proofs.slice();
  proofs[index] = change(proofs[index]);
  return { ...state, proofs };
};

// Pure and tolerant: the stream has no replay on reconnect, so any event may be missing.
export function applyEvent(state: RunState, event: RunEvent): RunState {
  switch (event.type) {
    case "run.started":
      return {
        ...state,
        agentId: event.agent_id,
        task: event.data.task_signature,
        memoryEnabled: event.data.memory_enabled,
        phase: "running",
      };
    case "memory.retrieved": {
      // `retrieve` is not a node.created role in the contract, so the tree synthesises it here.
      const retrieve: RunNode = {
        id: "retrieve",
        parentId: null,
        role: "retrieve",
        version: "",
        label: "Retrieve memory",
        status: "done",
      };
      return {
        ...state,
        memory: event.data.entries,
        tokenBudget: event.data.token_budget,
        nodes: { ...state.nodes, retrieve },
        order: state.order.includes("retrieve") ? state.order : ["retrieve", ...state.order],
      };
    }
    case "node.created": {
      const { node_id, parent_id, role, version, label } = event.data;
      const parentId = parent_id ?? (state.nodes.retrieve ? "retrieve" : null);
      return {
        ...state,
        nodes: { ...state.nodes, [node_id]: { id: node_id, parentId, role, version, label, status: "running" } },
        order: state.order.includes(node_id) ? state.order : [...state.order, node_id],
      };
    }
    case "node.updated": {
      const node = state.nodes[event.data.node_id];
      if (!node) return state;
      const { status, scores, total, duration_ms } = event.data;
      return {
        ...state,
        nodes: {
          ...state.nodes,
          [node.id]: {
            ...node,
            status,
            scores: scores ?? node.scores,
            total: total ?? node.total,
            durationMs: duration_ms ?? node.durationMs,
          },
        },
      };
    }
    case "diff.ready": {
      const { from, to, unified_diff, changelog } = event.data;
      const diff = { from, to, unifiedDiff: unified_diff, changelog };
      return { ...state, diffs: [...state.diffs.filter((d) => !(d.from === from && d.to === to)), diff] };
    }
    case "proof.started":
      return { ...state, proofs: [...state.proofs, { from: event.data.from, to: event.data.to, step: 0, failed: false }] };
    case "proof.done": {
      const { from, to, proof_hash, proving_ms, verified_locally } = event.data;
      return updateProof(
        state,
        (p) => p.from === from && p.to === to,
        (p) => ({ ...p, step: 1, proofHash: proof_hash, provingMs: proving_ms, verifiedLocally: verified_locally }),
      );
    }
    case "ipfs.pinned": {
      const { entry_id, cid, gateway_url } = event.data;
      // The contract has no from/to here, so the entry belongs to the newest unpinned proof.
      return updateProof(
        state,
        (p) => !p.entryId,
        (p) => ({ ...p, step: 2, entryId: entry_id, cid, gatewayUrl: gateway_url }),
      );
    }
    case "chain.tx": {
      const { entry_id, tx, status, block, etherscan_url } = event.data;
      return updateProof(
        state,
        (p) => p.entryId === entry_id,
        (p) => ({
          ...p,
          step: Math.max(p.step, 3),
          failed: status === "reverted",
          tx,
          block: block ?? p.block,
          etherscanUrl: etherscan_url,
        }),
      );
    }
    case "chain.verified": {
      const { entry_id, reward_wei, tier } = event.data;
      return updateProof(
        state,
        (p) => p.entryId === entry_id,
        (p) => ({
          ...p,
          step: BigInt(reward_wei) > 0n ? 5 : 4,
          failed: false,
          rewardWei: reward_wei,
          tier: normaliseTier(tier),
        }),
      );
    }
    case "regression.recorded": {
      const { from, to, reason, entry_id } = event.data;
      return { ...state, regressions: [...state.regressions, { from, to, reason, entryId: entry_id }] };
    }
    case "run.finished":
      return { ...state, phase: "finished", finalVersion: event.data.final_version, totalGain: event.data.total_gain };
  }
}

export interface VersionScore {
  version: string;
  scores: Scores;
  total: number;
}

export const versionScores = (run: RunState): VersionScore[] =>
  run.order
    .map((id) => run.nodes[id])
    .filter((node) => node.role === "score" && node.scores && node.total !== undefined)
    .map((node) => ({ version: node.version, scores: node.scores as Scores, total: node.total as number }));

export const isVerified = (run: RunState, version: string) =>
  run.proofs.some((proof) => proof.to === version && proof.step >= 4 && !proof.failed);

export const isRegressed = (run: RunState, version: string) => run.regressions.some((r) => r.to === version);
