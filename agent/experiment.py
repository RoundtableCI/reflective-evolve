"""A/B test of inherited memory: Agent B's V1 on a sibling task, with and without it."""
import statistics
from pathlib import Path

from agent import harness, loop, memory

OUTPUT = Path(__file__).parent.parent / "shared" / "baked" / "experiment.json"


def score_v1(llm, spec, prompt, signature):
    code = loop.extract_code(llm.complete("generator", loop.SYSTEM_PROMPT, prompt))
    result = harness.score(code, signature)
    quality = loop.critique_code(llm, spec, code, result)["quality_score"]
    return result.scores[:3] + [quality]


def arm(vectors):
    totals = [harness.total_score(vector) for vector in vectors]
    return {
        "vectors": vectors,
        "totals": totals,
        "mean_vector": [round(statistics.mean(axis)) for axis in zip(*vectors)],
        "mean_total": round(statistics.mean(totals)),
    }


def median_pair(off, on):
    """The median delta, not the best one, so the headline number isn't cherry-picked."""
    deltas = sorted(
        (b - a, index) for index, (a, b) in enumerate(zip(off["totals"], on["totals"]))
    )
    delta, index = deltas[len(deltas) // 2]
    return {
        "trial": index + 1,
        "off": off["vectors"][index],
        "on": on["vectors"][index],
        "off_total": off["totals"][index],
        "on_total": on["totals"][index],
        "delta": delta,
        "tx": None,
        "block": None,
    }


def run(llm, signature, inherited, trials):
    task_dir, _ = harness.load_task(signature)
    spec = (task_dir / "spec.md").read_text(encoding="utf-8")
    with_memory = spec + memory.prompt_block(inherited)
    off = arm([score_v1(llm, spec, spec, signature) for _ in range(trials)])
    on = arm([score_v1(llm, spec, with_memory, signature) for _ in range(trials)])
    return {
        "task_signature": signature,
        "trials": trials,
        "off": off,
        "on": on,
        "proven": median_pair(off, on),
        "inherited": [item["entry_id"] for item in inherited],
        "confidence": [],
    }
