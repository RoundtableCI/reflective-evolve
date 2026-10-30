// Generates mock/baked.json: sample runs in the frozen event format from docs/02,
// so the UI never waits for the agent, the prover or the chain.
// All of this is synthetic and renders as `baked`. Replace with recorded runs when they exist.
//
//   node mock/generate.mjs
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const WEIGHTS = [40, 30, 15, 15];
const NOW = 1793350000000; // 30 Oct 2026, fixed so output is reproducible
const DAY = 86400000;

const total = (s) => s.reduce((sum, v, i) => sum + v * WEIGHTS[i], 0);
const hex = (seed, bytes = 32) => {
  let out = "";
  for (let i = 0; out.length < bytes * 2; i++) out += createHash("sha256").update(`${seed}:${i}`).digest("hex");
  return out.slice(0, bytes * 2);
};
const hash = (seed) => `0x${hex(seed)}`;
const address = (seed) => `0x${hex(seed, 20)}`;
const cid = (seed) => {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  const bytes = Buffer.from(hex(seed, 32), "hex");
  return `bafkrei${[...bytes, ...bytes].slice(0, 52).map((b) => alphabet[b % 32]).join("")}`;
};

const source = (name) => readFileSync(join(here, "src", `${name}.py`), "utf8");

// Same tool the agent uses (docs/03), so the shape matches real runs.
const unifiedDiff = (fromName, toName, fromLabel, toLabel) =>
  execFileSync(
    "python",
    [
      "-c",
      `import difflib,sys
a=open(sys.argv[1],encoding='utf8').read().splitlines(True)
b=open(sys.argv[2],encoding='utf8').read().splitlines(True)
sys.stdout.write(''.join(difflib.unified_diff(a,b,sys.argv[3],sys.argv[4])))`,
      join(here, "src", `${fromName}.py`),
      join(here, "src", `${toName}.py`),
      fromLabel,
      toLabel,
    ],
    { encoding: "utf8" },
  ).replace(/\r\n/g, "\n");

const GENERATOR = "Qwen/Qwen2.5-Coder-32B-Instruct";
const CRITIC = "deepseek-ai/DeepSeek-R1";

function buildRun({ id, title, agent, task, memory = null, versions }) {
  const events = [];
  let ts = NOW - 3 * 3600000 + id.length * 60000;
  const push = (type, data, gap = 0) => {
    ts += gap;
    events.push({ ts, run_id: id, agent_id: agent, type, data });
  };
  const work = (nodeId, durationMs, extra = {}) => {
    push("node.updated", { node_id: nodeId, status: "running" }, 200);
    push("node.updated", { node_id: nodeId, status: "done", duration_ms: durationMs, ...extra }, durationMs);
  };
  const node = (nodeId, parentId, role, version, label) =>
    push("node.created", { node_id: nodeId, parent_id: parentId, role, version, label }, 120);

  push("run.started", { task_signature: task, memory_enabled: Boolean(memory) });
  let parent = null;
  if (memory) push("memory.retrieved", { entries: memory, token_budget: 800 }, 1400);

  const scoresByVersion = {};
  let kept = 0;

  versions.forEach((v, i) => {
    const prev = versions[i - 1];
    const genId = `${i ? "revise" : "generate"}-${v.name}`;
    node(genId, parent, i ? "revise" : "generate", v.name, i ? `Revise to ${v.name}` : `Generate ${v.name}`);
    work(genId, 9000 + (i * 1700) % 4000);

    const scoreId = `score-${v.name}`;
    node(scoreId, genId, "score", v.name, `Score ${v.name}`);
    work(scoreId, 2100 + i * 240, { scores: v.scores, total: total(v.scores) });
    parent = scoreId;

    if (prev) {
      const keptVersion = versions[kept];
      const from = keptVersion.name;
      push(
        "diff.ready",
        {
          from: prev.name,
          to: v.name,
          unified_diff: unifiedDiff(prev.file, v.file, `${prev.name}/${task}.py`, `${v.name}/${task}.py`),
          changelog: v.changelog,
        },
        160,
      );

      if (total(v.scores) > total(keptVersion.scores)) {
        const entryId = hash(`${id}:${v.name}`);
        const proveId = `prove-${v.name}`;
        node(proveId, scoreId, "prove", v.name, `Prove ${from} to ${v.name}`);
        push("proof.started", { from, to: v.name }, 40);
        const provingMs = 18400 + i * 3300;
        work(proveId, provingMs);
        push(
          "proof.done",
          { from, to: v.name, proof_hash: hash(`${id}:proof:${v.name}`), proving_ms: provingMs, verified_locally: true },
          40,
        );

        const pinId = `pin-${v.name}`;
        node(pinId, proveId, "pin", v.name, "Pin to IPFS");
        work(pinId, 1300);
        const entryCid = cid(`${id}:${v.name}`);
        push("ipfs.pinned", { entry_id: entryId, cid: entryCid, gateway_url: "" }, 40);

        const submitId = `submit-${v.name}`;
        node(submitId, pinId, "submit", v.name, "Submit on Sepolia");
        push("node.updated", { node_id: submitId, status: "running" }, 200);
        const tx = hash(`${id}:tx:${v.name}`);
        push("chain.tx", { entry_id: entryId, tx, status: "pending", etherscan_url: "" }, 300);
        push(
          "chain.tx",
          { entry_id: entryId, tx, status: "confirmed", block: 7421800 + i * 11, etherscan_url: "" },
          12400,
        );
        push("node.updated", { node_id: submitId, status: "done", duration_ms: 12700 }, 60);
        push(
          "chain.verified",
          { entry_id: entryId, verifier_ok: true, reward_wei: "1000000000000000", tier: "candidate" },
          60,
        );
        kept = i;
      } else {
        push(
          "regression.recorded",
          { from, to: v.name, reason: v.reason, entry_id: hash(`${id}:negative:${v.name}`) },
          80,
        );
      }
    }

    scoresByVersion[v.name] = v.scores;

    const next = versions[i + 1];
    if (next) {
      const critiqueId = `critique-${v.name}`;
      node(critiqueId, scoreId, "critique", v.name, `Critique ${v.name}`);
      work(critiqueId, 8600 + i * 900);
      parent = critiqueId;
    }
  });

  const first = total(versions[0].scores);
  const final = total(versions[kept].scores);
  push(
    "run.finished",
    { final_version: versions[kept].name, scores_by_version: scoresByVersion, total_gain: final - first },
    400,
  );

  return {
    id,
    title,
    task,
    agent,
    provenance: "baked",
    // Only the critic sees findings, and the frozen stream has no field for them yet.
    findings: Object.fromEntries(versions.filter((v) => v.findings).map((v) => [v.name, v.findings])),
    models: { generator: GENERATOR, critic: CRITIC },
    events,
  };
}

// ---------------------------------------------------------------- Memory registry

const AGENT_A = address("agentA");
const AGENT_B = address("agentB");

// docs/05: recency-weighted, neutral prior 0.5, 0.05 decay per 30 idle days.
function confidenceAt(evidence, at) {
  const seen = evidence.filter((e) => e.ts <= at);
  if (!seen.length) return 0.5;
  const weight = (e) => 0.5 ** ((at - e.ts) / DAY / 7);
  const good = seen.filter((e) => e.supported).reduce((sum, e) => sum + weight(e), 0);
  const bad = seen.filter((e) => !e.supported).reduce((sum, e) => sum + weight(e), 0);
  const idleDays = (at - Math.max(...seen.map((e) => e.ts))) / DAY;
  return Math.max(0, good / (good + bad) - 0.05 * Math.floor(idleDays / 30));
}

const tierFor = (supported, contradicted) => {
  const net = supported - contradicted;
  const order = ["candidate", "validated", "trusted", "canonical"];
  const tier = Math.min(Math.max(net, 0), 3);
  return order[contradicted > supported ? Math.max(tier - 1, 0) : tier];
};

function entry(key, spec) {
  const created = NOW - spec.ageDays * DAY;
  const evidence = (spec.evidence ?? []).map((e, i) => ({
    ts: created + e.after * DAY,
    reporter: e.by === "B" ? AGENT_B : AGENT_A,
    supported: e.supported,
    reporter_entry_id: hash(`${key}:reporter:${i}`),
    tx: hash(`${key}:evidence:${i}`),
    note: e.note,
  }));
  const supported = evidence.filter((e) => e.supported).length;
  const contradicted = evidence.length - supported;
  const promotions = [{ ts: created, tier: "candidate" }];
  evidence.forEach((e, i) => {
    const counts = evidence.slice(0, i + 1);
    const s = counts.filter((x) => x.supported).length;
    const tier = tierFor(s, counts.length - s);
    if (tier !== promotions[promotions.length - 1].tier) promotions.push({ ts: e.ts, tier });
  });
  return {
    key,
    entry_id: hash(`entry:${key}`),
    cid: cid(`entry:${key}`),
    author: spec.agent === "B" ? AGENT_B : AGENT_A,
    agent_id: spec.agent === "B" ? "agentB" : "agentA",
    task_signature: spec.task,
    kind: spec.kind ?? "improvement",
    verified: spec.kind !== "regression",
    hypothesis: spec.hypothesis,
    failure_pattern: spec.failure,
    fix_summary: spec.fix,
    scores: spec.scores,
    tier: tierFor(supported, contradicted),
    confidence: Number(confidenceAt(evidence, NOW).toFixed(2)),
    supported,
    contradicted,
    supersedes: spec.supersedes ? hash(`entry:${spec.supersedes}`) : null,
    created_at: created,
    evidence,
    promotions,
    royalty_wei: String(supported * 300000000000000),
    reward_wei: spec.kind === "regression" ? "0" : "1000000000000000",
  };
}

const memory = [
  entry("capacity-zero", {
    task: "lru-cache",
    ageDays: 21,
    hypothesis: "Handling capacity=0 before insertion removes the crash class",
    failure: "IndexError popping an empty order list when capacity is 0",
    fix: "Return early from put when capacity is 0",
    scores: { old: [70, 40, 60, 55], new: [92, 75, 60, 70] },
    evidence: [
      { after: 4, supported: true, by: "A", note: "rate-limiter V1 kept its zero-limit guard" },
      { after: 11, supported: true, by: "B", note: "ttl-cache V1 passed the zero-capacity tests" },
      { after: 18, supported: true, by: "B", note: "ttl-cache gained 2595 with this entry inherited" },
    ],
  }),
  entry("update-order", {
    task: "lru-cache",
    ageDays: 16,
    hypothesis: "Updating an existing key must refresh recency, not evict",
    failure: "put on a known key evicted an unrelated entry and duplicated the order list",
    fix: "Branch on key presence before the capacity check",
    scores: { old: [92, 75, 60, 70], new: [100, 90, 72, 82] },
    evidence: [
      { after: 5, supported: true, by: "B", note: "ttl-cache put kept unrelated keys" },
      { after: 12, supported: true, by: "B", note: "Reused in interval-merge sibling suite" },
    ],
  }),
  entry("sentinel-default", {
    task: "lru-cache",
    ageDays: 12,
    supersedes: "none-return",
    hypothesis: "A caller default separates a stored None from a miss",
    failure: "get returned None for both a miss and a stored None",
    fix: "Add a default argument to get",
    scores: { old: [88, 70, 60, 66], new: [92, 75, 60, 70] },
    evidence: [{ after: 6, supported: true, by: "B", note: "ttl-cache None tests passed on V1" }],
  }),
  entry("none-return", {
    task: "lru-cache",
    ageDays: 19,
    hypothesis: "Raising KeyError on a miss removes the None ambiguity",
    failure: "get returned None for both a miss and a stored None",
    fix: "Raise KeyError from get",
    scores: { old: [70, 40, 60, 55], new: [84, 62, 60, 60] },
    evidence: [
      { after: 3, supported: false, by: "B", note: "Broke the spec's get contract in ttl-cache" },
      { after: 5, supported: false, by: "A", note: "Visible tests expect a return value on a miss" },
    ],
  }),
  entry("monotonic-clock", {
    task: "rate-limiter",
    ageDays: 14,
    hypothesis: "A monotonic clock stops wall-clock jumps from opening the limit",
    failure: "time.time adjustments released a full burst",
    fix: "Use time.monotonic for all window arithmetic",
    scores: { old: [80, 55, 70, 62], new: [96, 80, 70, 74] },
    evidence: [{ after: 7, supported: true, by: "B", note: "ttl-cache expiry used a monotonic clock on V1" }],
  }),
  entry("burst-after-idle", {
    task: "rate-limiter",
    ageDays: 8,
    hypothesis: "Capping refilled tokens at the burst size prevents idle credit",
    failure: "A long idle period granted more than the burst allowance",
    fix: "Clamp tokens to the bucket size on refill",
    scores: { old: [96, 80, 70, 74], new: [100, 88, 70, 78] },
  }),
  entry("touching-intervals", {
    task: "interval-merge",
    ageDays: 10,
    hypothesis: "Treating touching intervals as overlapping fixes the boundary class",
    failure: "[1,2] and [2,3] stayed separate",
    fix: "Use <= when comparing the next start to the current end",
    scores: { old: [76, 50, 68, 60], new: [94, 84, 68, 72] },
    evidence: [{ after: 4, supported: true, by: "A", note: "Reused for clock boundaries in rate-limiter" }],
  }),
  entry("eager-sweep", {
    task: "ttl-cache",
    ageDays: 2,
    kind: "regression",
    agent: "B",
    hypothesis: "Sweeping every expired key on each get keeps the cache exact",
    failure: "Full scan on the read path cost efficiency and broke two stale-read tests",
    fix: "Avoid: expire lazily on read and sweep only on write",
    scores: { old: [100, 90, 66, 78], new: [100, 85, 58, 74] },
  }),
  entry("linear-order-list", {
    task: "lru-cache",
    ageDays: 9,
    kind: "regression",
    hypothesis: "A sorted timestamp list makes eviction order easier to reason about",
    failure: "Every put became O(n log n) and timed out the benchmark",
    fix: "Avoid: keep O(1) recency updates",
    scores: { old: [92, 75, 60, 70], new: [92, 75, 41, 68] },
  }),
];

const bySlug = Object.fromEntries(memory.map((m) => [m.key, m]));
const inherited = (key, summary) => ({
  entry_id: bySlug[key].entry_id,
  cid: bySlug[key].cid,
  tier: bySlug[key].tier,
  confidence: bySlug[key].confidence,
  summary,
});

// ---------------------------------------------------------------- Runs

const runs = [
  buildRun({
    id: "run-a-lru",
    title: "Agent A, lru-cache",
    agent: "agentA",
    task: "lru-cache",
    versions: [
      {
        name: "V1",
        file: "lru_v1",
        scores: [70, 40, 60, 55],
        findings: [
          { severity: "high", issue: "put raises IndexError when capacity is 0", suggested_fix: "Return before touching order when capacity is 0" },
          { severity: "high", issue: "Updating an existing key evicts another entry and duplicates it in order", suggested_fix: "Branch on key presence before the capacity check" },
          { severity: "medium", issue: "get cannot tell a stored None from a miss", suggested_fix: "Accept a default argument" },
        ],
      },
      {
        name: "V2",
        file: "lru_v2",
        scores: [92, 75, 60, 70],
        changelog: [
          "Reject negative capacity in the constructor",
          "Return early from put when capacity is 0",
          "Refresh recency on update instead of evicting",
          "Add a default argument to get",
        ],
        findings: [
          { severity: "medium", issue: "order.remove makes get and put O(n)", suggested_fix: "Use OrderedDict.move_to_end" },
          { severity: "low", issue: "Two structures can drift apart if a call raises midway", suggested_fix: "Keep one source of truth" },
        ],
      },
      {
        name: "V3",
        file: "lru_v3",
        scores: [100, 90, 72, 82],
        changelog: ["Replace the dict and list pair with OrderedDict", "Make get and put O(1)"],
      },
    ],
  }),
  buildRun({
    id: "run-b-ttl-on",
    title: "Agent B, ttl-cache, memory on",
    agent: "agentB",
    task: "ttl-cache",
    memory: [
      inherited("capacity-zero", "Guard capacity 0 before insertion"),
      inherited("sentinel-default", "Let callers pass a default to get"),
      inherited("monotonic-clock", "Use a monotonic clock for time windows"),
      inherited("linear-order-list", "Avoid scans on the hot path"),
    ],
    versions: [
      {
        name: "V1",
        file: "ttl_on_v1",
        scores: [88, 80, 62, 71],
        findings: [
          { severity: "medium", issue: "ttl of 0 or below is accepted silently", suggested_fix: "Validate ttl in the constructor" },
          { severity: "medium", issue: "A key expiring exactly at the boundary is still returned", suggested_fix: "Compare with >=" },
          { severity: "low", issue: "Expired entries hold capacity until read", suggested_fix: "Sweep expired keys on write" },
        ],
      },
      {
        name: "V2",
        file: "ttl_on_v2",
        scores: [100, 90, 66, 78],
        changelog: ["Validate ttl in the constructor", "Treat the expiry boundary as expired", "Sweep expired keys on put"],
        findings: [{ severity: "low", issue: "Reads may hold expired neighbours in memory", suggested_fix: "Sweep on read as well" }],
      },
      {
        name: "V3",
        file: "ttl_on_v3",
        scores: [100, 85, 58, 74],
        changelog: ["Sweep expired keys on every get"],
        reason: "Sweeping on every read dropped efficiency and broke two stale-read tests",
      },
    ],
  }),
  buildRun({
    id: "run-b-ttl-off",
    title: "Agent B, ttl-cache, memory off",
    agent: "agentB",
    task: "ttl-cache",
    versions: [
      {
        name: "V1",
        file: "ttl_off_v1",
        scores: [64, 35, 62, 52],
        findings: [
          { severity: "high", issue: "put raises StopIteration when capacity is 0", suggested_fix: "Return before evicting when capacity is 0" },
          { severity: "high", issue: "Updating a known key evicts another entry at capacity", suggested_fix: "Only evict for new keys" },
          { severity: "medium", issue: "time.time can jump, so entries expire early or late", suggested_fix: "Use time.monotonic" },
        ],
      },
      {
        name: "V2",
        file: "ttl_off_v2",
        scores: [90, 72, 64, 68],
        changelog: ["Validate capacity", "Only evict for new keys", "Use a monotonic clock", "Delete expired entries on read"],
      },
    ],
  }),
];

// ---------------------------------------------------------------- A/B experiment

const trials = {
  off: [
    [64, 35, 62, 52],
    [66, 38, 60, 50],
    [62, 35, 64, 54],
  ],
  on: [
    [88, 80, 62, 71],
    [90, 78, 60, 72],
    [86, 82, 64, 70],
  ],
};
const meanVector = (rows) => rows[0].map((_, i) => Number((rows.reduce((s, r) => s + r[i], 0) / rows.length).toFixed(1)));
const meanTotal = (rows) => Number((rows.reduce((s, r) => s + total(r), 0) / rows.length).toFixed(1));

const experiment = {
  task_signature: "ttl-cache",
  trials: 3,
  off: { vectors: trials.off, totals: trials.off.map(total), mean_vector: meanVector(trials.off), mean_total: meanTotal(trials.off) },
  on: { vectors: trials.on, totals: trials.on.map(total), mean_vector: meanVector(trials.on), mean_total: meanTotal(trials.on) },
  proven: {
    trial: 1,
    off: trials.off[0],
    on: trials.on[0],
    off_total: total(trials.off[0]),
    on_total: total(trials.on[0]),
    delta: total(trials.on[0]) - total(trials.off[0]),
    tx: hash("experiment:delta"),
    block: 7422114,
  },
  inherited: ["capacity-zero", "sentinel-default", "monotonic-clock", "linear-order-list"].map((k) => bySlug[k].entry_id),
  confidence: ["capacity-zero", "sentinel-default", "monotonic-clock"].map((k) => {
    const m = bySlug[k];
    return {
      entry_id: m.entry_id,
      label: m.hypothesis,
      points: Array.from({ length: 11 }, (_, i) => {
        const at = NOW - (20 - i * 2) * DAY;
        return { day: i * 2 - 20, confidence: at < m.created_at ? null : Number(confidenceAt(m.evidence, at).toFixed(3)) };
      }),
    };
  }),
};

// ---------------------------------------------------------------- Chain log

const chainLog = [];
for (const m of memory) {
  chainLog.push({ event: "ImprovementRecorded", ts: m.created_at, entry_id: m.entry_id, actor: m.author, cid: m.cid, verified: m.verified, tx: hash(`log:${m.key}`) });
  if (m.verified) chainLog.push({ event: "RewardPaid", ts: m.created_at + 1000, entry_id: m.entry_id, actor: m.author, amount_wei: m.reward_wei, tx: hash(`log:${m.key}`) });
  m.evidence.forEach((e, i) => {
    chainLog.push({ event: "EvidencePosted", ts: e.ts, entry_id: m.entry_id, actor: e.reporter, supported: e.supported, tx: e.tx });
    if (e.supported) chainLog.push({ event: "RewardPaid", ts: e.ts + 1000, entry_id: m.entry_id, actor: m.author, amount_wei: "300000000000000", royalty: true, tx: hash(`royalty:${m.key}:${i}`) });
  });
}
chainLog.sort((a, b) => b.ts - a.ts);

const paid = chainLog.filter((r) => r.event === "RewardPaid").reduce((sum, r) => sum + BigInt(r.amount_wei), 0n);
const paidTo = (who) => chainLog.filter((r) => r.event === "RewardPaid" && r.actor === who).reduce((sum, r) => sum + BigInt(r.amount_wei), 0n);
const chain = {
  log: chainLog,
  balances: {
    agents: [
      { label: "Agent A", address: AGENT_A, wei: String(250000000000000000n + paidTo(AGENT_A)) },
      { label: "Agent B", address: AGENT_B, wei: String(250000000000000000n + paidTo(AGENT_B)) },
    ],
    escrow: { address: address("escrow"), wei: String(500000000000000000n - paid) },
    total_paid_wei: String(paid),
  },
  contracts: { registry: address("registry"), verifier: address("verifier"), escrow: address("escrow") },
};

writeFileSync(join(here, "baked.json"), `${JSON.stringify({ generated_for: NOW, runs, memory, experiment, chain }, null, 1)}\n`);
console.log(`runs ${runs.length}, events ${runs.reduce((n, r) => n + r.events.length, 0)}, memory ${memory.length}, chain rows ${chainLog.length}`);
for (const m of memory) console.log(m.key.padEnd(20), m.tier.padEnd(10), m.confidence, `+${m.supported}/-${m.contradicted}`);
console.log("proven", experiment.proven.off_total, experiment.proven.on_total, experiment.proven.delta, "means", experiment.off.mean_total, experiment.on.mean_total);
