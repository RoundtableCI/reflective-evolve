"use client";

import { useEffect, useRef } from "react";
import { bakedRun } from "@/lib/baked";
import { AXES, formatSeconds } from "@/lib/format";
import type { RunNode, RunState } from "@/lib/runState";
import { Glyph, HashChip, StatusBadge } from "./ui";

function proofFor(run: RunState, node: RunNode) {
  return run.proofs.find((proof) => proof.to === node.version);
}

export function NodeInspector({ run, node, onClose }: { run: RunState; node: RunNode; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const models = bakedRun(run.id)?.models;
  const proof = proofFor(run, node);
  const regression = run.regressions.find((r) => r.to === node.version);
  const findings = node.role === "critique" ? bakedRun(run.id)?.findings[node.version] : undefined;
  const model = node.role === "critique" ? models?.critic : node.role === "generate" || node.role === "revise" ? models?.generator : undefined;

  useEffect(() => close.current?.focus(), [node.id]);

  const dismiss = () => {
    const id = node.id;
    onClose();
    document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)?.focus();
  };

  return (
    <aside
      className="side frost inspector"
      aria-label={`Details for ${node.label}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") dismiss();
      }}
    >
      <section className="side-section">
        <h2 className="label">
          {node.role}
          <button ref={close} type="button" onClick={dismiss} aria-label="Close details">
            <Glyph name="cross" size={13} />
          </button>
        </h2>
        <p className="mb-2 text-base font-medium">{node.label}</p>
        <StatusBadge status={regression && node.version === regression.to ? "regression" : node.status} />
      </section>

      <section className="side-section">
        <dl className="kv">
          {model ? (
            <>
              <dt>model</dt>
              <dd className="mono">{model}</dd>
            </>
          ) : null}
          {node.durationMs ? (
            <>
              <dt>duration</dt>
              <dd className="mono">{formatSeconds(node.durationMs)}</dd>
            </>
          ) : null}
          {node.scores
            ? AXES.map((axis, i) => (
                <div className="contents" key={axis}>
                  <dt>{axis}</dt>
                  <dd className="mono">{node.scores?.[i]}</dd>
                </div>
              ))
            : null}
          {node.total !== undefined ? (
            <>
              <dt>total</dt>
              <dd className="mono">{node.total}</dd>
            </>
          ) : null}
          {node.role === "prove" && proof?.proofHash ? (
            <>
              <dt>proof</dt>
              <dd>
                <HashChip value={proof.proofHash} />
              </dd>
            </>
          ) : null}
          {node.role === "pin" && proof?.cid ? (
            <>
              <dt>cid</dt>
              <dd>
                <HashChip value={proof.cid} href={proof.gatewayUrl || undefined} />
              </dd>
            </>
          ) : null}
          {node.role === "submit" && proof?.tx ? (
            <>
              <dt>tx</dt>
              <dd>
                <HashChip value={proof.tx} href={proof.etherscanUrl || undefined} />
              </dd>
            </>
          ) : null}
        </dl>
      </section>

      {regression && regression.to === node.version ? (
        <section className="side-section">
          <p className="notice">
            {regression.to} scored lower than {regression.from}, so {regression.from} was kept. Saved as an Avoid entry.
          </p>
          <p className="mt-2 text-sm">{regression.reason}</p>
        </section>
      ) : null}

      {node.role === "critique" ? (
        <section className="side-section">
          <h2 className="label">Findings</h2>
          {findings?.length ? (
            <ul>
              {findings.map((finding) => (
                <li key={finding.issue} className="border-t border-white/10 py-2">
                  <span className="label">{finding.severity}</span>
                  <p className="m-0 text-[13px] leading-snug">{finding.issue}</p>
                  <p className="notice m-0 mt-1">{finding.suggested_fix}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="notice">No data for this node.</p>
          )}
        </section>
      ) : null}
    </aside>
  );
}
