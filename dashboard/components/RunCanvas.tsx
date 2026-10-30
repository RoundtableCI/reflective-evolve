"use client";

import {
  BaseEdge,
  getBezierPath,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { boundsFor, buildGraph, type RunNodeData } from "@/lib/runLayout";
import type { RunState } from "@/lib/runState";
import { Glyph } from "./ui";

const SHORT_LABEL: Record<string, string> = { pin: "IPFS", submit: "Sepolia" };

function Handles() {
  return (
    <>
      <Handle id="l" type="target" position={Position.Left} isConnectable={false} />
      <Handle id="t" type="target" position={Position.Top} isConnectable={false} />
      <Handle id="b" type="target" position={Position.Bottom} isConnectable={false} />
      <Handle id="r" type="source" position={Position.Right} isConnectable={false} />
      <Handle id="t" type="source" position={Position.Top} isConnectable={false} />
      <Handle id="b" type="source" position={Position.Bottom} isConnectable={false} />
    </>
  );
}

function RunNodeCard({ data }: NodeProps<Node<RunNodeData>>) {
  const { node, state, small, kept, selected, onSelect } = data;
  const version = node.role === "generate" || node.role === "revise" ? node.version : null;
  const title = small ? SHORT_LABEL[node.role] ?? node.version : (version ?? node.label);
  return (
    <>
      <Handles />
      <button
        type="button"
        className="rn nodrag"
        data-node-id={node.id}
        data-role={node.role}
        data-status={node.status}
        data-state={state}
        data-size={small ? "small" : undefined}
        aria-pressed={selected}
        aria-label={`${node.label}, ${node.status}${node.total !== undefined ? `, score ${node.total}` : ""}${kept ? `, regression, ${kept} was kept` : ""}`}
        onClick={() => onSelect(node.id)}
      >
        <span className="rn-role">
          {node.role}
          {node.status === "done" ? <Glyph name={state === "crack" ? "crack" : "tick"} size={11} /> : null}
          {node.status === "failed" ? <Glyph name="cross" size={11} /> : null}
        </span>
        {node.total !== undefined ? (
          <span className="rn-total">
            {node.total}
            {kept ? <span className="rn-kept">kept {kept}</span> : null}
          </span>
        ) : (
          <span className="rn-main">{title}</span>
        )}
      </button>
    </>
  );
}

function MirrorNode() {
  return (
    <div className="mirror-node">
      <span className="above">WRITES THE CODE</span>
      <span className="below">REVIEWS THE CODE</span>
    </div>
  );
}

function FlowEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const reduced = useReducedMotion();
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const tone = data?.tone as string;
  return (
    <>
      <BaseEdge path={path} className="flow-edge" data-tone={tone} />
      {data?.active && !reduced ? (
        <circle r="3" fill="var(--mist-100)">
          <animateMotion dur="1.1s" repeatCount="indefinite" path={path} />
        </circle>
      ) : null}
    </>
  );
}

const nodeTypes = { run: RunNodeCard, mirror: MirrorNode };
const edgeTypes = { flow: FlowEdge };

function Canvas({ run, selected, onSelect }: { run: RunState; selected: string | null; onSelect: (id: string) => void }) {
  const { fitBounds } = useReactFlow();
  const frame = useRef<HTMLDivElement>(null);
  const graph = useMemo(() => buildGraph(run, selected, onSelect), [run, selected, onSelect]);
  const memoryEnabled = run.memoryEnabled;

  // Fixed framing: the stage must not jump as nodes arrive during a run.
  const fit = useCallback(() => {
    fitBounds(boundsFor(run), { padding: 0.02 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitBounds, memoryEnabled]);

  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(fit);
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div ref={frame} style={{ width: "100%", height: "100%" }}>
      <ReactFlow
        nodes={graph.nodes}
        edges={graph.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={fit}
        colorMode="dark"
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        zoomOnScroll={false}
        zoomOnDoubleClick={false}
        panOnScroll={false}
        minZoom={0.3}
        maxZoom={1.25}
        style={{ background: "transparent" }}
      />
    </div>
  );
}

export function RunCanvas(props: { run: RunState; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
