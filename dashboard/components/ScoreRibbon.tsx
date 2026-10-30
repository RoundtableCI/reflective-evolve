"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { AXES, WEIGHTS } from "@/lib/format";
import { isRegressed, isVerified, versionScores, type RunState, type VersionScore } from "@/lib/runState";
import { Develop, Glyph } from "./ui";

const VERSION_COLOR = ["var(--v1)", "var(--v2)", "var(--v3)"];

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const previous = useRef(value);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      setShown(value);
      previous.current = value;
      return;
    }
    const controls = animate(previous.current, value, {
      duration: 0.6,
      ease: "easeOut",
      onUpdate: (latest) => setShown(Math.round(latest)),
    });
    previous.current = value;
    return () => controls.stop();
  }, [value, reduced]);

  return <>{shown}</>;
}

export function RadarMini({ version, color }: { version: VersionScore; color: string }) {
  const center = 20;
  const reach = 17;
  const points = version.scores.map((score, i) => {
    const angle = (i * Math.PI) / 2 - Math.PI / 2;
    const length = (score / 100) * reach;
    return `${(center + Math.cos(angle) * length).toFixed(1)},${(center + Math.sin(angle) * length).toFixed(1)}`;
  });
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 3v34M3 20h34" stroke="var(--line-strong)" />
      <polygon points={points.join(" ")} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

export function ScoreRibbon({ run }: { run: RunState }) {
  const versions = versionScores(run);
  const good = versions.filter((v) => !isRegressed(run, v.version));
  const latest = good[good.length - 1];
  const first = versions[0];
  const gain = latest && first ? latest.total - first.total : 0;
  const verified = latest ? isVerified(run, latest.version) : false;
  const color = (v: VersionScore, i: number) => (isRegressed(run, v.version) ? "var(--regression)" : VERSION_COLOR[i] ?? VERSION_COLOR[2]);

  return (
    <section className="ribbon" aria-label="Scores by version">
      <div className="ribbon-meta">
        <span className="label">{run.agentId === "agentB" ? "Agent B" : "Agent A"}</span>
        <strong>{run.task || "Waiting for a run"}</strong>
        <span className="notice">Memory {run.memoryEnabled ? "on" : "off"}</span>
      </div>
      {AXES.map((axis, a) => (
        <div className="axis" key={axis}>
          <div className="axis-head">
            <span className="label">{axis}</span>
            <span className="axis-value">{latest ? latest.scores[a] : "-"}</span>
          </div>
          <div className="rail" title={`Weight ${WEIGHTS[a]}`}>
            {versions.map((v, i) => (
              <i key={v.version} style={{ left: `${v.scores[a]}%`, background: color(v, i) }} title={`${v.version}: ${v.scores[a]}`} />
            ))}
          </div>
        </div>
      ))}
      <div className="ribbon-total" title="40 × correctness + 30 × robustness + 15 × efficiency + 15 × quality">
        <Develop proven={verified} className="display total-num">
          {latest ? <CountUp value={latest.total} /> : "0"}
        </Develop>
        <div>
          {gain > 0 ? (
            <div className="gain" style={verified ? { color: "var(--verified)" } : undefined}>
              {verified ? <Glyph name="tick" size={12} /> : null} +<CountUp value={gain} />
            </div>
          ) : null}
          <div className="radars">
            {versions.map((v, i) => (
              <RadarMini key={v.version} version={v} color={color(v, i)} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
