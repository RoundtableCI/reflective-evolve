"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useRuns } from "@/lib/store";
import { trackGlassLight } from "./GlassNav";
import { LiveBadge } from "./ui";

export function Dock() {
  const pathname = usePathname();
  const router = useRouter();
  const { activeRunId, runIds, sourceOf, playback, bridgeConfigured, live, connectLive, disconnectLive } = useRuns();
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    if (solid) document.documentElement.dataset.glass = "solid";
    else delete document.documentElement.dataset.glass;
  }, [solid]);

  const base = `/run/${activeRunId}`;
  const tabs = [
    { href: base, label: "Run", match: (p: string) => /^\/run\/[^/]+$/.test(p) },
    { href: `${base}/diff`, label: "Diff", match: (p: string) => p.endsWith("/diff") },
    { href: `${base}/proof`, label: "Proof", match: (p: string) => p.endsWith("/proof") },
    { href: "/memory", label: "Memory", match: (p: string) => p === "/memory" },
    { href: "/experiment", label: "A/B", match: (p: string) => p === "/experiment" },
    { href: "/chain", label: "Chain", match: (p: string) => p === "/chain" },
  ];

  const onRunChange = (id: string) => {
    const suffix = pathname.endsWith("/diff") ? "/diff" : pathname.endsWith("/proof") ? "/proof" : "";
    router.push(`/run/${id}${suffix}`);
  };

  const onRunScreen = pathname.startsWith("/run/");
  const source = onRunScreen ? sourceOf(activeRunId) : live === "on" ? "live" : "baked";
  const replaying = onRunScreen && playback.runId === activeRunId && playback.playing;

  return (
    <header className="dock frost">
      <Link href="/" className="wordmark">
        Reflections
      </Link>
      <div className="dock-tools">
        <label>
          <span className="sr-only">Run</span>
          <select className="select" value={activeRunId} onChange={(e) => onRunChange(e.target.value)}>
            {runIds.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        {bridgeConfigured ? (
          <button
            type="button"
            className="toggle"
            aria-pressed={live !== "off"}
            onClick={live === "off" ? connectLive : disconnectLive}
          >
            {live === "off" ? "Connect live" : live === "lost" ? "Reconnecting" : "Disconnect"}
          </button>
        ) : null}
        <button type="button" className="toggle" aria-pressed={solid} onClick={() => setSolid(!solid)}>
          Solid glass
        </button>
        <LiveBadge source={source} suffix={replaying ? `x${playback.speed}` : undefined} />
      </div>
      <nav className="tabs" aria-label="Screens" onPointerMove={trackGlassLight}>
        {tabs.map((tab) => (
          <Link key={tab.label} href={tab.href} className="glass" aria-current={tab.match(pathname) ? "page" : undefined}>
            {tab.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
