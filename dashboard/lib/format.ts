import { formatEther } from "viem";
import type { Scores, Tier } from "./events";

export const AXES = ["correctness", "robustness", "efficiency", "quality"] as const;
export const WEIGHTS: Scores = [40, 30, 15, 15];
const TIERS: Tier[] = ["candidate", "validated", "trusted", "canonical"];

export const totalScore = (scores: readonly number[]) => scores.reduce((sum, value, i) => sum + value * WEIGHTS[i], 0);

// The contract enum arrives as a number, or as a name such as "Validated".
export const normaliseTier = (tier: string | number): Tier =>
  typeof tier === "number" ? TIERS[tier] ?? "candidate" : TIERS.find((name) => name === tier.toLowerCase()) ?? "candidate";

export const truncateHash = (value: string, head = 6, tail = 4) =>
  value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;

export const formatEth = (wei: string) => `${Number(formatEther(BigInt(wei))).toFixed(4)} ETH`;

export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

// UTC and locale-free so server and client render the same string.
export const formatTime = (ts: number) => `${new Date(ts).toISOString().slice(0, 16).replace("T", " ")} UTC`;
