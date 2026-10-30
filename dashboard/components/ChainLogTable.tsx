"use client";

import { useEffect, useMemo, useState } from "react";
import { bakedChain, type ChainRow } from "@/lib/baked";
import { chainConfigured, etherscanTx, fetchChainLog } from "@/lib/chain";
import { formatEth, formatTime } from "@/lib/format";
import { useRuns } from "@/lib/store";
import { HashChip, SampleNote, StatusBadge } from "./ui";

const FILTERS = ["All", "ImprovementRecorded", "EvidencePosted", "RewardPaid"] as const;

function detail(row: ChainRow) {
  if (row.event === "RewardPaid") return `${formatEth(row.amount_wei ?? "0")}${row.royalty ? " royalty" : ""}`;
  if (row.event === "EvidencePosted") return row.supported ? "Supported" : "Contradicted";
  return row.verified ? "Verified" : "Negative memory";
}

export function ChainLogTable() {
  const { live } = useRuns();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [liveRows, setLiveRows] = useState<ChainRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const sample = !liveRows;
  const rows = liveRows ?? bakedChain.log;

  useEffect(() => {
    if (live !== "on" || !chainConfigured) return;
    let cancelled = false;
    fetchChainLog()
      .then((log) => !cancelled && setLiveRows(log))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [live]);

  const visible = useMemo(() => (filter === "All" ? rows : rows.filter((row) => row.event === filter)), [rows, filter]);
  const { agents, escrow, total_paid_wei } = bakedChain.balances;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>On-chain record</h1>
          <p>Every improvement, reuse report and reward, as written to Sepolia.</p>
        </div>
        <span className="notice">
          {visible.length} of {rows.length} events
        </span>
      </header>
      {sample ? <SampleNote /> : null}
      {failed ? <p className="sample-note">Could not read Sepolia logs. Showing sample data.</p> : null}
      <div className="strip">
        {agents.map((agent) => (
          <div key={agent.address}>
            <span className="label">{agent.label}</span>
            <div className="strip-value">{formatEth(agent.wei)}</div>
          </div>
        ))}
        <div>
          <span className="label">Escrow</span>
          <div className="strip-value">{formatEth(escrow.wei)}</div>
        </div>
        <div>
          <span className="label">Rewards paid</span>
          <div className="strip-value">{formatEth(total_paid_wei)}</div>
        </div>
      </div>
      <div className="filters" role="group" aria-label="Filter events">
        {FILTERS.map((name) => (
          <button key={name} type="button" className="btn" aria-pressed={filter === name} onClick={() => setFilter(name)}>
            {name}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="ledger-scroll">
          <table className="ledger">
            <thead>
              <tr className="label">
                <th scope="col">Event</th>
                <th scope="col">Outcome</th>
                <th scope="col">Entry</th>
                <th scope="col">Actor</th>
                <th scope="col">Tx</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row, i) => (
                <tr key={`${row.tx}-${row.event}-${i}`}>
                  <td className="mono">{row.event}</td>
                  <td>
                    {row.event === "EvidencePosted" && !row.supported ? (
                      <StatusBadge status="unverified" />
                    ) : row.verified === false ? (
                      <StatusBadge status="unverified" />
                    ) : (
                      detail(row)
                    )}
                  </td>
                  <td>
                    <HashChip value={row.entry_id} />
                  </td>
                  <td>
                    <HashChip value={row.actor} />
                  </td>
                  <td>
                    <HashChip value={row.tx} href={sample ? undefined : etherscanTx(row.tx)} />
                  </td>
                  <td className="mono text-xs text-mist-300">{row.ts ? formatTime(row.ts) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="notice p-6">No improvements recorded yet. Start a run to see one here.</p>
      )}
    </>
  );
}
