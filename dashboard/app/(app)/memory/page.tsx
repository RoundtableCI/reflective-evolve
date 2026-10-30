"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EntryAudit } from "@/components/EntryAudit";
import { SampleNote, StatusBadge, TierBadge } from "@/components/ui";
import { bakedMemory, type MemoryEntry } from "@/lib/baked";
import { fetchMemory } from "@/lib/bridge";
import { useRuns } from "@/lib/store";

const MemoryGraph = dynamic(() => import("@/components/MemoryGraph").then((m) => m.MemoryGraph), { ssr: false });

const TASKS = [...new Set(bakedMemory.map((entry) => entry.task_signature))];

export default function MemoryPage() {
  const { live } = useRuns();
  const [entries, setEntries] = useState<MemoryEntry[]>(bakedMemory);
  const [selected, setSelected] = useState<string | null>(null);
  const [asList, setAsList] = useState(false);
  const [error, setError] = useState(false);

  // Tier and confidence come from the bridge when it is connected. /memory has no evidence
  // history, so a live entry keeps whatever detail the baked registry already has.
  useEffect(() => {
    if (live !== "on") return;
    let cancelled = false;
    Promise.all(TASKS.map((task) => fetchMemory(task, 20)))
      .then((results) => {
        if (cancelled) return;
        const ranked = new Map(results.flat().map((r) => [r.entry_id, r]));
        setError(false);
        setEntries(bakedMemory.map((entry) => ({ ...entry, ...ranked.get(entry.entry_id) })));
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [live]);

  const toggle = useCallback((id: string) => setSelected((current) => (current === id ? null : id)), []);
  const entry = useMemo(() => entries.find((item) => item.entry_id === selected), [entries, selected]);

  return (
    <>
      <header className="page-head">
        <div>
          <span className="label">Exhibit 04</span>
          <h1>Memory registry</h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="notice">Rows are tiers. Dashed line: supersedes. Dashed box: unverified or contradicted.</span>
          <button type="button" className="btn" aria-pressed={asList} onClick={() => setAsList(!asList)}>
            View as list
          </button>
        </div>
      </header>
      {error ? <p className="sample-note">The IPFS gateway is slow. Showing the cached copy.</p> : null}
      {live !== "on" ? <SampleNote /> : null}
      <div className="memory-layout" data-open={Boolean(entry)}>
        <div className="min-h-0 min-w-0 overflow-auto">
          {asList ? (
            <table className="ledger">
              <thead>
                <tr className="label">
                  <th scope="col">Task</th>
                  <th scope="col">Entry</th>
                  <th scope="col">Tier</th>
                  <th scope="col">Confidence</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((item) => (
                  <tr key={item.entry_id}>
                    <td className="mono">{item.task_signature}</td>
                    <td>
                      <button type="button" className="text-left underline underline-offset-2" onClick={() => toggle(item.entry_id)}>
                        {item.fix_summary}
                      </button>
                    </td>
                    <td>
                      <TierBadge tier={item.tier} />
                    </td>
                    <td className="mono">{item.confidence.toFixed(2)}</td>
                    <td>
                      <StatusBadge status={item.verified && item.contradicted <= item.supported ? "verified" : "unverified"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <MemoryGraph key={entry ? "narrow" : "wide"} entries={entries} selected={selected} onSelect={toggle} />
          )}
        </div>
        {entry ? <EntryAudit entry={entry} sample={live !== "on"} onClose={() => setSelected(null)} /> : null}
      </div>
    </>
  );
}
