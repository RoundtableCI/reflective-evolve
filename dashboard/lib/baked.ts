import data from "@/mock/baked.json";
import type { RunEvent, Tier } from "./events";

export interface Finding {
  severity: string;
  issue: string;
  suggested_fix: string;
}

export interface BakedRun {
  id: string;
  title: string;
  task: string;
  agent: string;
  provenance: string;
  findings: Record<string, Finding[]>;
  models: { generator: string; critic: string };
  events: RunEvent[];
}

export interface Evidence {
  ts: number;
  reporter: string;
  supported: boolean;
  reporter_entry_id: string;
  tx: string;
  note: string;
}

export interface MemoryEntry {
  key: string;
  entry_id: string;
  cid: string;
  author: string;
  agent_id: string;
  task_signature: string;
  kind: string;
  verified: boolean;
  hypothesis: string;
  failure_pattern: string;
  fix_summary: string;
  scores: { old: number[]; new: number[] };
  tier: Tier;
  confidence: number;
  supported: number;
  contradicted: number;
  supersedes: string | null;
  created_at: number;
  evidence: Evidence[];
  promotions: { ts: number; tier: Tier }[];
  reward_wei: string;
}

export interface ChainRow {
  event: "ImprovementRecorded" | "EvidencePosted" | "RewardPaid";
  ts: number;
  entry_id: string;
  actor: string;
  tx: string;
  cid?: string;
  verified?: boolean;
  supported?: boolean;
  amount_wei?: string;
}

export const bakedRuns = data.runs as unknown as BakedRun[];
export const bakedMemory = data.memory as unknown as MemoryEntry[];
export const bakedChain = data.chain as unknown as {
  log: ChainRow[];
  balances: {
    agents: { label: string; address: string; wei: string }[];
    escrow: { address: string; wei: string };
    total_paid_wei: string;
  };
  contracts: { registry: string; verifier: string; escrow: string };
};

// The one real agent run in the box. Replayed, and clearly labelled, with no bridge needed.
export const REAL_RUN_ID = "live-a";

export const bakedRun = (id: string) => bakedRuns.find((run) => run.id === id);
export const entryById = (id: string) => bakedMemory.find((entry) => entry.entry_id === id);
