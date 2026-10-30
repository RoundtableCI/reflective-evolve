"use client";

import { useEffect, useRef } from "react";
import type { MemoryEntry } from "@/lib/baked";
import { formatEth, formatTime, totalScore } from "@/lib/format";
import { Glyph, HashChip, StatusBadge, TierBadge } from "./ui";

export function EntryAudit({ entry, sample, onClose }: { entry: MemoryEntry; sample: boolean; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), [entry.entry_id]);

  return (
    <aside
      className="side frost inspector"
      aria-label="Audit trail"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <section className="side-section">
        <h2 className="label">
          Audit trail
          <button ref={close} type="button" onClick={onClose} aria-label="Close audit trail">
            <Glyph name="cross" size={13} />
          </button>
        </h2>
        <p className="m-0 mb-2 text-[15px] leading-snug">{entry.hypothesis}</p>
        <div className="flex flex-wrap gap-3">
          <TierBadge tier={entry.tier} />
          {entry.verified ? <StatusBadge status="verified" /> : <StatusBadge status="unverified" />}
        </div>
      </section>
      <section className="side-section">
        <dl className="kv">
          <dt>author</dt>
          <dd>
            <HashChip value={entry.author} />
          </dd>
          <dt>cid</dt>
          <dd>
            <HashChip value={entry.cid} />
          </dd>
          <dt>scores</dt>
          <dd className="mono">
            {totalScore(entry.scores.old)} to {totalScore(entry.scores.new)}
          </dd>
          <dt>confidence</dt>
          <dd className="mono">{entry.confidence.toFixed(2)}</dd>
          <dt>failure</dt>
          <dd>{entry.failure_pattern}</dd>
          <dt>royalty</dt>
          <dd className="mono">{formatEth(entry.royalty_wei)}</dd>
          {sample ? (
            <>
              <dt>chain</dt>
              <dd className="notice">sample, no tx</dd>
            </>
          ) : null}
        </dl>
      </section>
      <section className="side-section">
        <h2 className="label">Evidence</h2>
        {entry.evidence.length ? (
          <ul>
            {entry.evidence.map((item) => (
              <li key={item.tx} className="border-t border-white/10 py-2">
                <StatusBadge status={item.supported ? "done" : "unverified"} />
                <p className="m-0 mt-1 text-[13px] leading-snug">{item.note}</p>
                <p className="notice m-0">{formatTime(item.ts)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="notice">No reuse recorded yet.</p>
        )}
      </section>
      <section className="side-section">
        <h2 className="label">Tier history</h2>
        <ul>
          {entry.promotions.map((step) => (
            <li key={`${step.tier}-${step.ts}`} className="flex justify-between gap-2 py-1">
              <TierBadge tier={step.tier} />
              <span className="notice">{formatTime(step.ts).slice(0, 10)}</span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
