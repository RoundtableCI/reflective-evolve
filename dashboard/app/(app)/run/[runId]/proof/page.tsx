"use client";

import { ProofPanel } from "@/components/ProofStepper";
import { RunNotFound } from "@/components/RunNotFound";
import { useRunRoute } from "@/lib/store";

export default function ProofPage({ params }: { params: { runId: string } }) {
  const run = useRunRoute(params.runId);
  if (!run) return <RunNotFound id={params.runId} />;
  return <ProofPanel run={run} />;
}
