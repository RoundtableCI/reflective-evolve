"use client";

import { bakedChain } from "@/lib/baked";
import { etherscanAddress, etherscanTx } from "@/lib/chain";
import { formatEth, formatSeconds } from "@/lib/format";
import { PROOF_STEPS, versionScores, type Proof, type Regression, type RunState } from "@/lib/runState";
import { useRuns } from "@/lib/store";
import { Develop, Glyph, HashChip, SampleNote, StatusBadge, TierBadge } from "./ui";

function stepState(proof: Proof, index: number) {
  if (proof.failed && index === 3) return "failed";
  if (index > proof.step) return "todo";
  // Proving and Tx pending are waits: reaching them means they are in progress.
  if (index === proof.step && (index === 0 || index === 3)) return "active";
  return index >= 4 ? "verified" : "done";
}

function failureText(proof: Proof) {
  if (proof.revertReason) return `The contract rejected this proof: ${proof.revertReason}.`;
  return proof.etherscanUrl
    ? "The transaction reverted. Open it on Etherscan for the reason."
    : "The transaction reverted. No reason was reported.";
}

function ProofSheet({ proof, run, sample }: { proof: Proof; run: RunState; sample: boolean }) {
  const totals = new Map(versionScores(run).map((v) => [v.version, v.total]));
  const oldTotal = totals.get(proof.from);
  const newTotal = totals.get(proof.to);
  const verified = proof.step >= 4 && !proof.failed;
  const noTx = sample ? "sample, no tx" : undefined;

  return (
    <article className="sheet" aria-label={`Proof of ${proof.from} to ${proof.to}`}>
      <div className={`sheet-glass ${verified ? "clear" : "frost"}`}>
        <div className="min-w-0">
          <span className="label">
            {proof.from} to {proof.to}
          </span>
          <h2 className="sheet-claim">
            <Develop proven={verified} className="display">
              {oldTotal} to {newTotal}
            </Develop>
          </h2>
          <div className="sheet-gain" data-verified={verified}>
            {verified ? <StatusBadge status="verified" /> : null} +{(newTotal ?? 0) - (oldTotal ?? 0)} points
          </div>
          <ol className="stepper">
            {PROOF_STEPS.map((step, i) => (
              <li key={step} data-state={stepState(proof, i)} aria-current={stepState(proof, i) === "active" ? "step" : undefined}>
                {step}
              </li>
            ))}
          </ol>
          {proof.failed ? <p className="notice mt-3" style={{ color: "var(--regression)" }}>{failureText(proof)}</p> : null}
        </div>
        <dl className="kv self-center">
          {proof.provingMs ? (
            <>
              <dt>proving</dt>
              <dd className="mono">{formatSeconds(proof.provingMs)}</dd>
            </>
          ) : null}
          {proof.proofHash ? (
            <>
              <dt>proof</dt>
              <dd>
                <HashChip value={proof.proofHash} />
              </dd>
            </>
          ) : null}
          {proof.cid ? (
            <>
              <dt>cid</dt>
              <dd>
                <HashChip value={proof.cid} href={proof.gatewayUrl || undefined} />
              </dd>
            </>
          ) : null}
          <dt>verifier</dt>
          <dd>
            <HashChip value={bakedChain.contracts.verifier} href={sample ? undefined : etherscanAddress(bakedChain.contracts.verifier)} />
          </dd>
          {proof.tx ? (
            <>
              <dt>tx</dt>
              <dd>
                <HashChip value={proof.tx} href={sample ? undefined : proof.etherscanUrl || etherscanTx(proof.tx)} note={noTx} />
              </dd>
            </>
          ) : null}
          {proof.block ? (
            <>
              <dt>block</dt>
              <dd className="mono">{proof.block}</dd>
            </>
          ) : null}
          {proof.rewardWei ? (
            <>
              <dt>reward</dt>
              <dd className="mono">{formatEth(proof.rewardWei)}</dd>
            </>
          ) : null}
          {proof.tier ? (
            <>
              <dt>tier</dt>
              <dd>
                <TierBadge tier={proof.tier} />
              </dd>
            </>
          ) : null}
        </dl>
      </div>
    </article>
  );
}

function RegressionSheet({ regression, run }: { regression: Regression; run: RunState }) {
  const totals = new Map(versionScores(run).map((v) => [v.version, v.total]));
  return (
    <article className="sheet crack crack-sheet" aria-label={`Regression at ${regression.to}`}>
      <span className="label">
        {regression.from} to {regression.to}
      </span>
      <h2 className="sheet-claim display" style={{ color: "var(--regression)" }}>
        {totals.get(regression.from)} to {totals.get(regression.to)}
      </h2>
      <p className="m-0 flex items-center gap-2">
        <Glyph name="crack" />
        {regression.to} scored lower than {regression.from}, so {regression.from} was kept. Saved as an Avoid entry. No reward was requested.
      </p>
      <p className="notice mt-2">{regression.reason}</p>
    </article>
  );
}

export function ProofPanel({ run }: { run: RunState }) {
  const { sourceOf } = useRuns();
  const sample = sourceOf(run.id) === "baked";
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Proof</h1>
          <p>Each improvement gets a cryptographic proof that its score really went up, recorded on Sepolia.</p>
        </div>
      </header>
      {sample ? <SampleNote /> : null}
      <div className="proofs">
        {!run.proofs.length && !run.regressions.length ? <p className="notice">No proofs yet. They start when a version beats the last one.</p> : null}
        {run.proofs.map((proof) => (
          <ProofSheet key={`${proof.from}-${proof.to}`} proof={proof} run={run} sample={sample} />
        ))}
        {run.regressions.map((regression) => (
          <RegressionSheet key={regression.entryId} regression={regression} run={run} />
        ))}
      </div>
      <p className="limits">
        This proof shows the new score beats the old one under committed weights. It does not prove the harness ran honestly. The harness digest is published so anyone can re-run it.
      </p>
    </>
  );
}
