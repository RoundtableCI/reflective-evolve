"use client";

import { useState } from "react";
import { entryById } from "@/lib/baked";
import type { InheritedEntry } from "@/lib/events";
import type { RunState } from "@/lib/runState";
import { TierBadge } from "./ui";

// memory.retrieved carries no kind, so Avoid comes from the registry entry when we have it.
const isAvoid = (entry: InheritedEntry) =>
  entryById(entry.entry_id)?.kind === "regression" || /^avoid/i.test(entry.summary);

function Item({ entry }: { entry: InheritedEntry }) {
  const [open, setOpen] = useState(false);
  const hypothesis = entryById(entry.entry_id)?.hypothesis;
  return (
    <button type="button" className="mem-item" aria-expanded={open} onClick={() => setOpen(!open)} title={hypothesis}>
      <span className="mem-item-top">
        <TierBadge tier={entry.tier} />
        <span className="notice">{entry.confidence.toFixed(2)}</span>
      </span>
      <p>{entry.summary}</p>
      {open && hypothesis ? <p className="notice">{hypothesis}</p> : null}
      <span className="meter" style={{ display: "block" }} aria-label={`Confidence ${entry.confidence.toFixed(2)}`}>
        <i style={{ width: `${entry.confidence * 100}%` }} />
      </span>
      <div className="mem-reflection" aria-hidden="true">
        {entry.summary}
      </div>
    </button>
  );
}

export function MemoryPanel({ run }: { run: RunState }) {
  const lessons = run.memory.filter((entry) => !isAvoid(entry));
  const avoid = run.memory.filter(isAvoid);

  if (!run.memoryEnabled) {
    return (
      <aside className="side frost memory-rail" aria-label="Memory">
        <section className="side-section">
          <h2 className="label">Memory</h2>
          <p className="notice">Memory is off for this run. The agent starts with no inherited entries.</p>
        </section>
      </aside>
    );
  }

  return (
    <aside className="side frost memory-rail" aria-label="Memory">
      <section className="side-section">
        <h2 className="label">
          Lessons <span>{lessons.length}</span>
        </h2>
        {lessons.length ? lessons.map((entry) => <Item key={entry.entry_id} entry={entry} />) : <p className="notice">No entries match this task yet.</p>}
      </section>
      <section className="side-section">
        <h2 className="label">
          Avoid <span>{avoid.length}</span>
        </h2>
        {avoid.length ? avoid.map((entry) => <Item key={entry.entry_id} entry={entry} />) : <p className="notice">No failures on record for this task.</p>}
      </section>
      {run.tokenBudget ? (
        <section className="side-section">
          <p className="notice">Token budget {run.tokenBudget}</p>
        </section>
      ) : null}
    </aside>
  );
}
