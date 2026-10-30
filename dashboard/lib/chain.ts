import type { Address } from "viem";
import deployments from "../../shared/deployments.sepolia.json";
import type { ChainRow } from "./baked";

// Must be a keyless RPC: everything NEXT_PUBLIC_ reaches the browser.
const RPC_URL = process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL;
const REGISTRY = process.env.NEXT_PUBLIC_REGISTRY_ADDRESS as Address | undefined;

export const chainConfigured = Boolean(RPC_URL && REGISTRY);
export const VERIFIER_ADDRESS = deployments.verifier;
export const REGISTRY_ADDRESS = deployments.registry;
export const etherscanTx = (tx: string) => `https://sepolia.etherscan.io/tx/${tx}`;
export const etherscanAddress = (address: string) => `https://sepolia.etherscan.io/address/${address}`;

export interface ChainSummary {
  block: number;
  entries: number;
  paidWei: string;
}

// Read for the status strip. Null without a keyless RPC, so nothing here is ever a guess.
export async function fetchChainSummary(): Promise<ChainSummary | null> {
  if (!RPC_URL || !REGISTRY) return null;
  const [{ createPublicClient, http }, { sepolia }] = await Promise.all([import("viem"), import("viem/chains")]);
  const client = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const [block, log] = await Promise.all([client.getBlockNumber(), fetchChainLog(BigInt(deployments.deployBlock))]);
  const paid = log.reduce((sum, row) => sum + BigInt(row.amount_wei ?? 0), 0n);
  return { block: Number(block), entries: log.filter((row) => row.event === "ImprovementRecorded").length, paidWei: String(paid) };
}

// The fallback from docs/06: direct log reads for when the bridge stream is down.
export async function fetchChainLog(fromBlock = 0n): Promise<ChainRow[]> {
  if (!RPC_URL || !REGISTRY) return [];
  // Loaded here so viem stays out of every screen that only needs an Etherscan link.
  const [{ createPublicClient, http, parseAbi }, { sepolia }] = await Promise.all([import("viem"), import("viem/chains")]);
  const events = parseAbi([
    "event ImprovementRecorded(bytes32 indexed entryId, address indexed author, bytes32 indexed taskSignature, string cid, bool verified)",
    "event EvidencePosted(bytes32 indexed entryId, address indexed reporter, bool supported, uint8 newTier)",
    "event RewardPaid(bytes32 indexed entryId, address indexed to, uint256 amount)",
  ]);
  const client = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const logs = await client.getLogs({ address: REGISTRY, events, fromBlock });
  return logs
    .map((log): ChainRow => {
      const base = { ts: 0, entry_id: log.args.entryId ?? "", tx: log.transactionHash ?? "" };
      if (log.eventName === "ImprovementRecorded") {
        return { ...base, event: log.eventName, actor: log.args.author ?? "", cid: log.args.cid, verified: log.args.verified };
      }
      if (log.eventName === "EvidencePosted") {
        return { ...base, event: log.eventName, actor: log.args.reporter ?? "", supported: log.args.supported };
      }
      return { ...base, event: log.eventName, actor: log.args.to ?? "", amount_wei: String(log.args.amount ?? 0n) };
    })
    .reverse();
}
