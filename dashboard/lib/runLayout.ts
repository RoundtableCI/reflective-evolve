import type { Edge, Node } from "@xyflow/react";
import { isRegressed, isVerified, type RunNode, type RunState } from "./runState";

const COLUMN = 262;
const STEP = 131;
const PROOF_STEP = 88;
const PROOF_OFFSET = 60;

// Lanes around the mirror line: the generator above it, the independent critic below it.
const LANE = { proof: -112, generator: 0, mirror: 127, critic: 190 };

export type NodeState = "plain" | "clear" | "crack";

export interface RunNodeData extends Record<string, unknown> {
  node: RunNode;
  state: NodeState;
  small: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}

const versionIndex = (version: string) => Math.max(Number(version.replace(/\D/g, "")) - 1, 0);

function positionOf(node: RunNode, run: RunState) {
  const column = versionIndex(node.version) * COLUMN;
  // A failed version sinks below the line and stays there.
  const lane = isRegressed(run, node.version) ? LANE.critic : LANE.generator;
  switch (node.role) {
    case "retrieve":
      return { x: -STEP, y: LANE.generator };
    case "generate":
    case "revise":
      return { x: column, y: lane };
    case "score":
      return { x: column + STEP, y: lane };
    case "critique":
      return { x: column + STEP, y: LANE.critic };
    case "prove":
      return { x: column + PROOF_OFFSET, y: LANE.proof };
    case "pin":
      return { x: column + PROOF_OFFSET + PROOF_STEP, y: LANE.proof };
    case "submit":
      return { x: column + PROOF_OFFSET + PROOF_STEP * 2, y: LANE.proof };
  }
}

const isProofRole = (node: RunNode) => node.role === "prove" || node.role === "pin" || node.role === "submit";

function stateOf(node: RunNode, run: RunState): NodeState {
  if (node.role === "critique" || node.role === "retrieve") return "plain";
  if (isRegressed(run, node.version)) return "crack";
  return isVerified(run, node.version) ? "clear" : "plain";
}

export const boundsFor = (run: RunState) => {
  const left = run.memoryEnabled ? -STEP - 12 : -12;
  return { x: left, y: LANE.proof - 14, width: 860 - left, height: LANE.critic + 64 + 14 - (LANE.proof - 14) };
};

export function buildGraph(run: RunState, selected: string | null, onSelect: (id: string) => void) {
  const bounds = boundsFor(run);
  const mirror: Node = {
    id: "mirror",
    type: "mirror",
    position: { x: bounds.x, y: LANE.mirror },
    data: {},
    draggable: false,
    selectable: false,
    focusable: false,
    zIndex: -1,
  };

  const present = run.order.map((id) => run.nodes[id]);
  const positions = new Map(present.map((node) => [node.id, positionOf(node, run)]));

  const nodes: Node[] = present.map((node) => ({
    id: node.id,
    type: "run",
    position: positions.get(node.id) as { x: number; y: number },
    draggable: false,
    selectable: false,
    focusable: false,
    data: {
      node,
      state: stateOf(node, run),
      small: isProofRole(node),
      selected: selected === node.id,
      onSelect,
    } satisfies RunNodeData,
  }));

  const edges: Edge[] = present
    .filter((node) => node.parentId && positions.has(node.parentId))
    .map((node) => {
      const from = positions.get(node.parentId as string) as { x: number; y: number };
      const to = positions.get(node.id) as { x: number; y: number };
      const rises = to.y < from.y - 40;
      const falls = to.y > from.y + 40;
      return {
        id: `${node.parentId}-${node.id}`,
        source: node.parentId as string,
        target: node.id,
        sourceHandle: rises ? "t" : falls ? "b" : "r",
        targetHandle: rises ? "b" : falls ? "t" : "l",
        type: "flow",
        focusable: false,
        data: {
          active: node.status === "running",
          tone: stateOf(node, run) === "crack" ? "regression" : isProofRole(node) && isVerified(run, node.version) ? "verified" : "plain",
        },
      };
    });

  return { nodes: [mirror, ...nodes], edges };
}
