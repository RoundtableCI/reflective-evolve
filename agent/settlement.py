import hashlib
import json

from agent import entry as entries

BAKED_REWARD_WEI = 10**15


def _baked_tx(entry_id):
    return "baked-tx-" + hashlib.sha256(entry_id.encode("utf-8")).hexdigest()[:24]


class BakedSettlement:
    """Stands in for the prover, Pinata and Sepolia. Every output is labelled baked: true."""

    def __init__(self, sink, tree):
        self.sink = sink
        self.tree = tree

    def settle_improvement(self, entry, parent_id):
        step = {"from": entry["from_version"], "to": entry["to_version"]}
        prove = self.tree.node(parent_id, "prove", entry["to_version"], "Prove improvement")
        self.sink.emit("proof.started", step)
        cid = entries.baked_cid(entry)
        entry_id = entries.derive_entry_id(
            cid,
            entry["score_hash_old"],
            entry["score_hash_new"],
            entry["task_signature"],
            entry["agent_address"],
        )
        self.sink.emit(
            "proof.done",
            {**step, "proof_hash": None, "proving_ms": 0, "verified_locally": False, "baked": True},
        )
        self.tree.done(prove)
        self._save(entry_id, cid, entry)
        self._record(entry_id, cid, prove, entry["to_version"])
        self.sink.emit(
            "chain.verified",
            {"entry_id": entry_id, "verifier_ok": True, "reward_wei": BAKED_REWARD_WEI, "tier": "Candidate", "baked": True},
        )
        return entry_id

    def settle_regression(self, entry, parent_id, reason):
        cid = entries.baked_cid(entry)
        entry_id = entries.derive_negative_entry_id(cid, entry["task_signature"], entry["agent_address"])
        self._save(entry_id, cid, entry)
        self._record(entry_id, cid, parent_id, entry["to_version"])
        self.sink.emit(
            "regression.recorded",
            {"from": entry["from_version"], "to": entry["to_version"], "reason": reason, "entry_id": entry_id},
        )
        return entry_id

    def _save(self, entry_id, cid, entry):
        folder = self.sink.path.parent / "entries"
        folder.mkdir(exist_ok=True)
        record = {"entry_id": entry_id, "cid": cid, "entry": entry}
        (folder / f"{entry_id}.json").write_text(json.dumps(record, indent=2), encoding="utf-8")

    def _record(self, entry_id, cid, parent_id, version):
        pin = self.tree.node(parent_id, "pin", version, "Pin memory entry")
        self.sink.emit("ipfs.pinned", {"entry_id": entry_id, "cid": cid, "gateway_url": None, "baked": True})
        self.tree.done(pin)
        submit = self.tree.node(pin, "submit", version, "Submit on-chain")
        tx = _baked_tx(entry_id)
        common = {"entry_id": entry_id, "tx": tx, "etherscan_url": None, "baked": True}
        self.sink.emit("chain.tx", {**common, "status": "pending"})
        self.sink.emit("chain.tx", {**common, "status": "confirmed", "block": 0})
        self.tree.done(submit)
