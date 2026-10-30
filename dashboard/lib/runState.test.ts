import { describe, expect, it } from "vitest";
import baked from "../mock/baked.json";
import type { RunEvent, Scores } from "./events";
import { formatEth, normaliseTier, totalScore, truncateHash } from "./format";
import { applyEvent, emptyRun, isRegressed, isVerified, versionScores } from "./runState";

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
