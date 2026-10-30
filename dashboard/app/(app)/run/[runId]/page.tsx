"use client";

import { useCallback, useState } from "react";
import { MemoryPanel } from "@/components/MemoryPanel";
import { NodeInspector } from "@/components/NodeInspector";
import { RunCanvas } from "@/components/RunCanvas";
import { RunNotFound } from "@/components/RunNotFound";
import { RunStatus } from "@/components/RunStatus";
import { ScoreRibbon } from "@/components/ScoreRibbon";
import { Transport } from "@/components/Transport";
import { useRunRoute } from "@/lib/store";

export default function RunPage({ params }: { params: { runId: string } }) {
  const run = useRunRoute(params.runId);
  const [selected, setSelected] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setSelected((current) => (current === id ? null : id)), []);

  if (!run) return <RunNotFound id={params.runId} />;

  const node = selected ? run.nodes[selected] : undefined;

  return (
    <div className="run" data-inspector={Boolean(node)}>
      <ScoreRibbon run={run} />
      <MemoryPanel run={run} />
      <div className="canvas">
        <RunStatus run={run} />
        <RunCanvas run={run} selected={selected} onSelect={toggle} />
        <Transport runId={params.runId} />
      </div>
      {node ? <NodeInspector run={run} node={node} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}
