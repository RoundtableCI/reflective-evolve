"use client";

import { use } from "react";
import { DiffViewer } from "@/components/DiffViewer";
import { RunNotFound } from "@/components/RunNotFound";
import { useRunRoute } from "@/lib/store";

export default function DiffPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = use(params);
  const run = useRunRoute(runId);
  if (!run) return <RunNotFound id={runId} />;
  return <DiffViewer run={run} />;
}
