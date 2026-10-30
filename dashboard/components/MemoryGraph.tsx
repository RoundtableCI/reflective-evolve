"use client";

import { Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { useMemo } from "react";
import type { MemoryEntry } from "@/lib/baked";
import type { Tier } from "@/lib/events";
import { Glyph, TierBadge } from "./ui";

const TIERS: Tier[] = ["canonical", "trusted", "validated", "candidate"];
const COLUMN = 214;
const ROW = 108;
const LABEL_WIDTH = 94;

interface EntryData extends Record<string, unknown> {
  entry: MemoryEntry;
  selected: boolean;
  onSelect: (id: string) => void;
}

export const isBad = (entry: MemoryEntry) => !entry.verified || entry.contradicted > entry.supported;

function EntryNode({ data }: NodeProps<Node<EntryData>>) {
  const { entry, selected, onSelect } = data;
  // Node size carries confidence, per docs/06.
  const width = 148 + entry.confidence * 44;
  const bad = isBad(entry);
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <button
        type="button"
        className="mg-node nodrag"
        style={{ width, minHeight: 74 }}
        data-tier={entry.tier}
        data-bad={bad}
        aria-pressed={selected}
        aria-label={`${entry.fix_summary}, ${entry.tier}, confidence ${entry.confidence.toFixed(2)}${bad ? ", unverified" : ""}`}
        onClick={() => onSelect(entry.entry_id)}
      >
        <span className="flex items-center justify-between gap-2">
          <TierBadge tier={entry.tier} />
          {bad ? (
            <span className="badge" data-tone="regression" title="Unverified or contradicted">
              <Glyph name="crack" size={12} />
            </span>
          ) : null}
        </span>
        <p>{entry.fix_summary}</p>
      </button>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </>
  );
}

function TierRow({ data }: NodeProps<Node<{ label: string }>>) {
  return (
    <div className="mg-tier">
      <span className="label">{data.label}</span>
    </div>
  );
}

function ColumnHead({ data }: NodeProps<Node<{ label: string }>>) {
  return (
    <div className="mg-column">
      <span className="label">{data.label}</span>
    </div>
  );
}

const nodeTypes = { entry: EntryNode, tier: TierRow, column: ColumnHead };

function buildGraph(entries: MemoryEntry[], selected: string | null, onSelect: (id: string) => void) {
  const tasks = [...new Set(entries.map((entry) => entry.task_signature))];
  const staticNode = { draggable: false, selectable: false, focusable: false };
  const rowY = (tier: Tier) => 30 + TIERS.indexOf(tier) * ROW;

  const nodes: Node[] = [
    ...TIERS.map((tier) => ({ id: `tier-${tier}`, type: "tier", position: { x: 0, y: rowY(tier) - 8 }, data: { label: tier }, ...staticNode, zIndex: -1 })),
    ...tasks.map((task, i) => ({ id: `task-${task}`, type: "column", position: { x: LABEL_WIDTH + i * COLUMN, y: 0 }, data: { label: task }, ...staticNode })),
  ];

  // Same task and tier stack downwards, so the lowest row can hold more than one entry.
  const taken = new Map<string, number>();
  for (const entry of entries) {
    const cell = `${entry.task_signature}:${entry.tier}`;
    const count = taken.get(cell) ?? 0;
    taken.set(cell, count + 1);
    nodes.push({
      id: entry.entry_id,
      type: "entry",
      position: { x: LABEL_WIDTH + tasks.indexOf(entry.task_signature) * COLUMN, y: rowY(entry.tier) + count * 84 },
      data: { entry, selected: selected === entry.entry_id, onSelect } satisfies EntryData,
      ...staticNode,
    });
  }

  const ids = new Set(entries.map((entry) => entry.entry_id));
  const edges: Edge[] = entries
    .filter((entry) => entry.supersedes && ids.has(entry.supersedes))
    .map((entry) => ({
      id: `${entry.entry_id}-supersedes`,
      source: entry.entry_id,
      target: entry.supersedes as string,
      focusable: false,
      style: { stroke: "var(--mist-300)", strokeWidth: 1.25, strokeDasharray: "5 4" },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#b4bec9" },
    }));

  return { nodes, edges };
}

export function MemoryGraph({
  entries,
  selected,
  onSelect,
}: {
  entries: MemoryEntry[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const graph = useMemo(() => buildGraph(entries, selected, onSelect), [entries, selected, onSelect]);
  return (
    <ReactFlow
      nodes={graph.nodes}
      edges={graph.edges}
      nodeTypes={nodeTypes}
      colorMode="dark"
      fitView
      fitViewOptions={{ padding: 0.04 }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      zoomOnScroll={false}
      zoomOnDoubleClick={false}
      minZoom={0.3}
      maxZoom={1.1}
      style={{ background: "transparent" }}
    />
  );
}
