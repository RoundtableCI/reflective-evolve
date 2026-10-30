import { createPublicClient, http, parseAbi, type Address } from "viem";
import { sepolia } from "viem/chains";
import type { ChainRow } from "./baked";

// Must be a keyless RPC: everything NEXT_PUBLIC_ reaches the browser.
const RPC_URL = process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL;
const REGISTRY = process.env.NEXT_PUBLIC_REGISTRY_ADDRESS as Address | undefined;

export const chainConfigured = Boolean(RPC_URL && REGISTRY);
export const etherscanTx = (tx: string) => `https://sepolia.etherscan.io/tx/${tx}`;
export const etherscanAddress = (address: string) => `https://sepolia.etherscan.io/address/${address}`;

const REGISTRY_EVENTS = parseAbi([
  "event ImprovementRecorded(bytes32 indexed entryId, address indexed author, bytes32 indexed taskSignature, string cid, bool verified)",
  "event EvidencePosted(bytes32 indexed entryId, address indexed reporter, bool supported, uint8 newTier)",
  "event RewardPaid(bytes32 indexed entryId, address indexed to, uint256 amount)",
]);

// The fallback from docs/06: direct log reads for when the bridge stream is down.
export async function fetchChainLog(fromBlock = 0n): Promise<ChainRow[]> {
  if (!RPC_URL || !REGISTRY) return [];
  const client = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  const logs = await client.getLogs({ address: REGISTRY, events: REGISTRY_EVENTS, fromBlock });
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
