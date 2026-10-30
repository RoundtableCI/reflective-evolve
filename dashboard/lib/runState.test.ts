import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import baked from "../mock/baked.json";
import type { RunEvent, Scores } from "./events";
import { formatEth, normaliseTier, totalScore, truncateHash } from "./format";
import { boundsFor, buildGraph } from "./runLayout";
import { applyEvent, emptyRun, isRegressed, isVerified, runStatus, versionEntries, versionScores } from "./runState";

const replay = (id: string) => {
  const run = baked.runs.find((r) => r.id === id)!;
  return (run.events as RunEvent[]).reduce(applyEvent, emptyRun(id));
};

describe("scores", () => {
  it("uses the circuit weights", () => {
    expect(totalScore([70, 40, 60, 55])).toBe(5725);
    expect(totalScore([92, 75, 60, 70])).toBe(7880);
  });

  it("every baked total matches its vector", () => {
    for (const run of baked.runs) {
      for (const event of run.events as RunEvent[]) {
        if (event.type === "node.updated" && event.data.scores) {
          expect(event.data.total).toBe(totalScore(event.data.scores as Scores));
        }
      }
    }
  });
});

describe("applyEvent", () => {
  it("rebuilds a full improving run from the stream", () => {
    const run = replay("run-a-lru");
    expect(run.phase).toBe("finished");
    expect(versionScores(run).map((v) => v.total)).toEqual([5725, 7880, 9010]);
    expect(run.proofs).toHaveLength(2);
    expect(run.proofs.every((p) => p.step === 5 && p.cid && p.tx)).toBe(true);
    expect(isVerified(run, "V3")).toBe(true);
    expect(run.totalGain).toBe(3285);
  });

  it("records a regression, keeps the last good version and pays nothing", () => {
    const run = replay("run-b-ttl-on");
    expect(run.finalVersion).toBe("V2");
    expect(isRegressed(run, "V3")).toBe(true);
    expect(isVerified(run, "V3")).toBe(false);
    expect(run.proofs.map((p) => p.to)).toEqual(["V2"]);
  });

  it("synthesises the retrieve node and hangs the first version from it", () => {
    const run = replay("run-b-ttl-on");
    expect(run.order[0]).toBe("retrieve");
    expect(run.nodes["generate-V1"].parentId).toBe("retrieve");
    expect(run.memory).toHaveLength(4);
  });

  it("marks a reverted tx as failed and links proofs by entry", () => {
    const base = { ts: 0, run_id: "x", agent_id: "a" };
    const events: RunEvent[] = [
      { ...base, type: "proof.started", data: { from: "V1", to: "V2" } },
      { ...base, type: "ipfs.pinned", data: { entry_id: "e", cid: "c", gateway_url: "" } },
      { ...base, type: "chain.tx", data: { entry_id: "e", tx: "t", status: "reverted", etherscan_url: "" } },
    ];
    const run = events.reduce(applyEvent, emptyRun("x"));
    expect(run.proofs[0].failed).toBe(true);
    expect(run.proofs[0].tx).toBe("t");
  });

  it("ignores updates for unknown nodes and entries", () => {
    const base = { ts: 0, run_id: "x", agent_id: "a" };
    const state = emptyRun("x");
    expect(applyEvent(state, { ...base, type: "node.updated", data: { node_id: "nope", status: "done" } })).toBe(state);
    expect(
      applyEvent(state, {
        ...base,
        type: "chain.verified",
        data: { entry_id: "nope", verifier_ok: true, reward_wei: "1", tier: 0 },
      }),
    ).toBe(state);
  });
});

describe("format", () => {
  it("normalises tier enums and strings", () => {
    expect(normaliseTier(2)).toBe("trusted");
    expect(normaliseTier("canonical")).toBe("canonical");
  });

  it("formats values", () => {
    expect(truncateHash("0x1234567890abcdef")).toBe("0x1234…cdef");
    expect(formatEth("1000000000000000")).toBe("0.0010 ETH");
  });
});

describe("experiment", () => {
  it("keeps the proven delta separate from the means", () => {
    const { proven, off, on } = baked.experiment;
    expect(proven.delta).toBe(proven.on_total - proven.off_total);
    expect(proven.delta).toBe(2595);
    expect(on.mean_total - off.mean_total).not.toBe(proven.delta);
  });
});

// A run recorded by the agent itself. Unlike mock/, its critique, prove and pin nodes hang off the
// tree the way agent/loop.py really emits them, including a regression that branches from V1.
const recorded = readFileSync(new URL("../../shared/sample_events.jsonl", import.meta.url), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as RunEvent);
const recordedRun = () => recorded.reduce(applyEvent, emptyRun("sample"));

describe("the agent's real stream", () => {
  it("normalises tier names and keeps the entry kind", () => {
    const { memory } = recordedRun();
    expect(memory.map((entry) => entry.tier)).toEqual(["validated", "candidate"]);
    expect(memory[1].kind).toBe("regression");
    expect(normaliseTier("Trusted")).toBe("trusted");
  });

  it("keeps the CID and tx of a regression, which has no proof", () => {
    const run = recordedRun();
    expect(run.proofs.map((p) => p.to)).toEqual(["V3"]);
    const v2 = versionEntries(run).find((entry) => entry.to === "V2");
    expect(v2?.cid).toMatch(/^baked-/);
    expect(v2?.tx).toMatch(/^baked-tx-/);
  });

  it("labels offline runs as baked", () => {
    expect(recordedRun().baked).toBe(true);
    expect(replay("run-a-lru").baked).toBe(false);
  });

  it("survives the bridge resending its history", () => {
    const once = recordedRun();
    const twice = recorded.reduce(applyEvent, once);
    expect(twice.proofs).toEqual(once.proofs);
    expect(twice.regressions).toEqual(once.regressions);
    expect(twice.order).toEqual(once.order);
  });

  it("does not hand a resent pin to the next proof", () => {
    const pinned = recorded.findIndex((event) => event.type === "ipfs.pinned" && event.data.entry_id.startsWith("0xdd1b"));
    const midway = recorded.slice(0, pinned + 1).reduce(applyEvent, emptyRun("sample"));
    const next: RunEvent = { ...recorded[0], type: "proof.started", data: { from: "V3", to: "V4" } };
    const resent = [next, recorded[pinned]].reduce(applyEvent, midway);
    expect(resent.proofs.find((p) => p.to === "V4")?.entryId).toBeUndefined();
  });

  it("reports what the run is doing", () => {
    expect(runStatus(emptyRun("x"))).toBe("Waiting for the first event.");
    expect(runStatus(recordedRun())).toBe("Kept V3, +2400 over V1.");
    const proving = recorded.findIndex((event) => event.type === "proof.started");
    expect(runStatus(recorded.slice(0, proving + 1).reduce(applyEvent, emptyRun("sample")))).toBe("Proving V3 beat V1");
  });

  it("shows the reason a transaction reverted", () => {
    const entry_id = "0xdd1b57cf1e2f1870f022bc16a3d4e77541fd616dad3b5fc5592cd2d0b5695c5c";
    const pinned = recorded.findIndex((event) => event.type === "ipfs.pinned" && event.data.entry_id === entry_id);
    const reverted: RunEvent = {
      ...recorded[0],
      type: "chain.tx",
      data: { entry_id, tx: null, status: "reverted", etherscan_url: null, reason: "score did not improve" },
    };
    const run = [...recorded.slice(0, pinned + 1), reverted].reduce(applyEvent, emptyRun("sample"));
    expect(runStatus(run)).toBe("The contract rejected this proof: score did not improve.");
  });
});

describe("tree layout", () => {
  const SIZE = { full: { width: 118, height: 64 }, small: { width: 78, height: 44 } };

  const overlaps = (run: ReturnType<typeof recordedRun>) => {
    const boxes = buildGraph(run, null, () => {})
      .nodes.filter((node) => node.type === "run")
      .map((node) => ({ id: node.id, ...node.position, ...SIZE[(node.data as { small: boolean }).small ? "small" : "full"] }));
    return boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
        .map((b) => `${a.id}/${b.id}`),
    );
  };

  it("never stacks one node on another", () => {
    expect(overlaps(recordedRun())).toEqual([]);
    for (const run of baked.runs) expect(overlaps(replay(run.id))).toEqual([]);
  });

  it("keeps a failed version readable when the one after it also fails", () => {
    const second: RunEvent = { ...recorded[0], type: "regression.recorded", data: { from: "V1", to: "V3", reason: "lower", entry_id: "0xother" } };
    expect(overlaps(applyEvent(recordedRun(), second))).toEqual([]);
  });

  it("marks which version was kept, and starts settlement edges at the score", () => {
    const run = recordedRun();
    const { nodes, edges } = buildGraph(run, null, () => {});
    expect(nodes.find((node) => node.id === "n5")?.data.kept).toBe("V1");
    expect(edges.find((edge) => edge.target === "n12")?.source).toBe("n10");
  });

  it("frames every node", () => {
    const run = recordedRun();
    const bounds = boundsFor(run);
    for (const node of buildGraph(run, null, () => {}).nodes) {
      if (node.type === "run") expect(node.position.y + 64).toBeLessThanOrEqual(bounds.y + bounds.height);
    }
  });
});
