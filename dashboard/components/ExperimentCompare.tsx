"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { bakedExperiment, entryById } from "@/lib/baked";
import { etherscanTx } from "@/lib/chain";
import { AXES } from "@/lib/format";
import { useRuns } from "@/lib/store";
import { Develop, HashChip, SampleNote, StatusBadge, TierBadge } from "./ui";

const SERIES_DASH = ["", "6 4", "2 3"];

function MirrorBars() {
  const { proven } = bakedExperiment;
  return (
    <div className="ab-chart" role="img" aria-label="V1 score per axis, without memory against with memory">
      {AXES.map((axis, i) => (
        <div className="ab-row" key={axis}>
          <div className="ab-bar" data-side="left">
            <i style={{ width: `${proven.off[i] * 0.86}%` }} />
            <b style={{ right: `calc(${proven.off[i] * 0.86}% + 8px)` }}>{proven.off[i]}</b>
          </div>
          <span className="label">{axis}</span>
          <div className="ab-bar" data-side="right">
            <i style={{ width: `${proven.on[i] * 0.86}%` }} />
            <b style={{ left: `calc(${proven.on[i] * 0.86}% + 8px)` }}>{proven.on[i]}</b>
          </div>
        </div>
      ))}
    </div>
  );
}

function ConfidenceChart() {
  const [mounted, setMounted] = useState(false);
  const [asTable, setAsTable] = useState(false);
  useEffect(() => setMounted(true), []);

  const rows = bakedExperiment.confidence[0].points.map((point, i) => ({
    day: point.day,
    ...Object.fromEntries(bakedExperiment.confidence.map((series, s) => [`s${s}`, series.points[i].confidence])),
  }));

  return (
    <>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="label">Confidence of inherited entries, last 20 days</h2>
        <button type="button" className="toggle" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          Table
        </button>
      </div>
      {asTable ? (
        <table className="ledger">
          <thead>
            <tr className="label">
              <th scope="col">Entry</th>
              <th scope="col">Now</th>
            </tr>
          </thead>
          <tbody>
            {bakedExperiment.confidence.map((series) => (
              <tr key={series.entry_id}>
                <td>{series.label}</td>
                <td className="mono">{series.points[series.points.length - 1].confidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div style={{ height: 136 }}>
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
                  <CartesianGrid vertical={false} stroke="rgb(255 255 255 / 0.08)" />
                  <XAxis dataKey="day" tick={{ fill: "#b4bec9", fontSize: 11 }} stroke="rgb(255 255 255 / 0.28)" tickFormatter={(d) => (d === 0 ? "today" : `${d}d`)} />
                  <YAxis domain={[0, 1]} ticks={[0, 0.5, 1]} tick={{ fill: "#b4bec9", fontSize: 11 }} stroke="rgb(255 255 255 / 0.28)" />
                  <Tooltip
                    contentStyle={{ background: "#141a22", border: "1px solid rgb(255 255 255 / 0.28)", borderRadius: 0, fontSize: 12 }}
                    labelFormatter={(d) => `${d} days`}
                    formatter={(value, name) => [value as number, bakedExperiment.confidence[Number(String(name).slice(1))].label]}
                  />
                  {bakedExperiment.confidence.map((series, s) => (
                    <Line
                      key={series.entry_id}
                      dataKey={`s${s}`}
                      type="stepAfter"
                      stroke="#eef2f6"
                      strokeWidth={2}
                      strokeDasharray={SERIES_DASH[s]}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : null}
          </div>
          <ul className="mt-1 flex flex-wrap gap-x-4">
            {bakedExperiment.confidence.map((series, s) => (
              <li key={series.entry_id} className="notice flex items-center gap-2">
                <svg width="22" height="4" aria-hidden="true">
                  <line x1="0" y1="2" x2="22" y2="2" stroke="#eef2f6" strokeWidth="2" strokeDasharray={SERIES_DASH[s]} />
                </svg>
                {entryById(series.entry_id)?.fix_summary}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export function ExperimentCompare() {
  const { live } = useRuns();
  const sample = live !== "on";
  const { proven, off, on, inherited, task_signature, trials } = bakedExperiment;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Does memory help?</h1>
          <p>The same agent on the same task, once starting from nothing and once with memory from another agent.</p>
        </div>
      </header>
      {sample ? <SampleNote /> : null}
      <section className="ab-head">
        <div className="ab-arm">
          <span className="label">Agent B, {task_signature}</span>
          <h2>Without memory</h2>
          <p className="axis-value mt-1">{proven.off_total}</p>
        </div>
        <div className="grid justify-items-center">
          <Develop proven className="display ab-delta">
            +{proven.delta}
          </Develop>
          <span className="flex items-center gap-2">
            <StatusBadge status="verified" />
            <span className="notice">V1 of trial {proven.trial}, each arm</span>
          </span>
          <HashChip value={proven.tx} href={sample ? undefined : etherscanTx(proven.tx)} note={sample ? "sample, no tx" : undefined} />
        </div>
        <div className="ab-arm" data-side="right">
          <span className="label">Agent B, {task_signature}</span>
          <h2>With inherited memory</h2>
          <p className="axis-value mt-1">{proven.on_total}</p>
        </div>
      </section>
      <MirrorBars />
      <div className="ab-totals notice">
        <span>Mean of {trials} trials, not proven: {off.mean_total}</span>
        <span>Mean of {trials} trials, not proven: {on.mean_total}</span>
      </div>
      <div className="ab-lower">
        <section>
          <h2 className="label mb-1">Inherited entries</h2>
          <ul>
            {inherited.map((id) => {
              const entry = entryById(id);
              if (!entry) return null;
              return (
                <li key={id} className="flex items-baseline justify-between gap-3 border-t border-white/10 py-1">
                  <span className="text-[13px] leading-tight">{entry.fix_summary}</span>
                  <TierBadge tier={entry.tier} />
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <ConfidenceChart />
        </section>
      </div>
    </>
  );
}
