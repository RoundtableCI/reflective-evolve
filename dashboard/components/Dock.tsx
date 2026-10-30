"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { REAL_RUN_ID, bakedRun } from "@/lib/baked";
import { useRuns } from "@/lib/store";
import { trackGlassLight } from "./GlassNav";
import { rippleChange } from "./Ripple";
import { Glyph, LiveBadge } from "./ui";

export function Dock() {
  const pathname = usePathname();
  const router = useRouter();
  const { activeRunId, runIds, runs, liveRuns, sourceOf, playback, bridgeConfigured, live, connectLive, disconnectLive, restart } = useRuns();
  const base = `/run/${activeRunId}`;
  const tabs = [
    { href: base, label: "Run", match: (p: string) => /^\/run\/[^/]+$/.test(p) },
    { href: `${base}/diff`, label: "Changes", match: (p: string) => p.endsWith("/diff") },
    { href: `${base}/proof`, label: "Proof", match: (p: string) => p.endsWith("/proof") },
    { href: "/memory", label: "Memory", match: (p: string) => p === "/memory" },
    { href: "/experiment", label: "Compare", match: (p: string) => p === "/experiment" },
    { href: "/chain", label: "On-chain", match: (p: string) => p === "/chain" },
  ];

  const onRunChange = (id: string) => {
    const suffix = pathname.endsWith("/diff") ? "/diff" : pathname.endsWith("/proof") ? "/proof" : "";
    router.push(`/run/${id}${suffix}`);
  };

  const onRunScreen = pathname.startsWith("/run/");

  // A run that starts while connected takes the stage. Finished ones from the bridge's history do not.
  const newest = liveRuns[liveRuns.length - 1];
  const followNewest = onRunScreen && newest !== undefined && runs[newest]?.phase === "running";
  const follow = useRef(onRunChange);
  follow.current = onRunChange;
  useEffect(() => {
    if (followNewest) follow.current(newest);
  }, [followNewest, newest]);

  // Compare reads the recorded experiment, whatever the bridge is doing.
  const source = pathname === "/experiment" ? "recorded" : onRunScreen ? sourceOf(activeRunId) : live === "on" ? "live" : "baked";
  const replaying = onRunScreen && playback.runId === activeRunId && playback.playing;

  return (
    <header className="dock frost">
      <Link href="/" className="wordmark" aria-label="Reflections">
        Reflect<span className="moon-i">ı</span>ons
      </Link>
      <div className="dock-tools">
        <label>
          <span className="sr-only">Run</span>
          <select className="select" value={activeRunId} onChange={(e) => onRunChange(e.target.value)}>
            {runIds.map((id) => (
              <option key={id} value={id}>
                {bakedRun(id)?.title ?? id}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="toggle inline-flex items-center gap-1.5"
          onClick={() => {
            rippleChange(() => restart(REAL_RUN_ID));
            router.push(`/run/${REAL_RUN_ID}`);
          }}
        >
          <Glyph name="play" size={11} />
          Play real run
        </button>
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
