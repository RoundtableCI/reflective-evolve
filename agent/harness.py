"""Scores candidate code into the integer vector from docs/02-INTERFACES.md.

Model-written code is untrusted, so it runs in a locked-down Docker container. Code
that ships in this repository runs in a plain subprocess, which is NOT a security
boundary. HARNESS_SANDBOX=unsafe-local runs everything that way, at your own risk.
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import uuid
from dataclasses import dataclass, field
from pathlib import Path

AGENT_DIR = Path(__file__).parent
TASKS_DIR = AGENT_DIR / "tasks"
RUNNER = AGENT_DIR / "sandbox_runner.py"
WEIGHTS = (40, 30, 15, 15)
TEST_TIMEOUT_S = 10
BENCH_TIMEOUT_S = 30
MAX_RESULT_BYTES = 64_000
ENV_ALLOWLIST = ("SYSTEMROOT", "WINDIR", "TEMP", "TMP")
SANDBOX_IMAGE = "python:3.11-slim"
CONTAINER_START_S = 20
SHIPPED_CODE = (AGENT_DIR / "fixtures", AGENT_DIR.parent / "shared" / "baked" / "experiment_code")


class SandboxUnavailable(RuntimeError):
    """Raised instead of scoring zero, so a missing sandbox never looks like bad code."""


@dataclass
class HarnessResult:
    scores: list
    total: int
    failed_tests: list = field(default_factory=list)


def total_score(scores):
    return sum(w * s for w, s in zip(WEIGHTS, scores))


def load_task(signature):
    task_dir = TASKS_DIR / signature.replace("-", "_")
    return task_dir, json.loads((task_dir / "task.json").read_text(encoding="utf-8"))


def test_suite_hash(signature):
    task_dir, _ = load_task(signature)
    digest = hashlib.sha256()
    for path in sorted(task_dir.glob("*")):
        if path.is_file():
            digest.update(path.name.encode())
            digest.update(path.read_bytes())
    return "0x" + digest.hexdigest()


def _sandbox_env():
    return {k: os.environ[k] for k in ENV_ALLOWLIST if k in os.environ}


def _normalise(code):
    return code.replace("\r\n", "\n").strip()


def _is_shipped(code):
    wanted = _normalise(code)
    return any(
        _normalise(path.read_text(encoding="utf-8")) == wanted
        for folder in SHIPPED_CODE
        for path in folder.glob("*.py")
    )


def _require_docker():
    try:
        found = subprocess.run(
            ["docker", "image", "inspect", SANDBOX_IMAGE], capture_output=True, timeout=30
        ).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        found = False
    if not found:
        raise SandboxUnavailable(
            f"Untrusted code needs the Docker sandbox. Start Docker and run: docker pull {SANDBOX_IMAGE}"
        )


def docker_command(name, mode, suite_path, candidate_path):
    suite_path, candidate_path = Path(suite_path), Path(candidate_path)
    mounts = [
        (RUNNER, "/sandbox/runner.py"),
        (suite_path.parent, "/sandbox/task"),
        (candidate_path, "/sandbox/candidate.py"),
    ]
    command = [
        "docker", "run", "--rm", "--name", name, "--pull", "never",
        "--network", "none", "--read-only", "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges", "--user", "65534:65534",
        "--pids-limit", "64", "--memory", "256m", "--cpus", "1",
    ]
    for source, target in mounts:
        command += ["--mount", f"type=bind,source={source.resolve()},target={target},readonly"]
    return command + [
        SANDBOX_IMAGE, "python", "-I", "-B", "/sandbox/runner.py", mode,
        f"/sandbox/task/{suite_path.name}", "/sandbox/candidate.py",
    ]


def _run(mode, suite_path, candidate_path, workdir, timeout, contained):
    try:
        if contained:
            name = f"reflective-evolve-{uuid.uuid4().hex}"
            try:
                proc = subprocess.run(
                    docker_command(name, mode, suite_path, candidate_path),
                    capture_output=True,
                    timeout=timeout + CONTAINER_START_S,
                )
            except subprocess.TimeoutExpired:
                # Killing the docker client leaves the container running.
                subprocess.run(["docker", "kill", name], capture_output=True, timeout=30)
                return None
            if proc.returncode == 125:
                raise SandboxUnavailable(proc.stderr.decode(errors="replace").strip())
        else:
            command = [sys.executable, "-I", str(RUNNER), mode, str(suite_path), str(candidate_path)]
            proc = subprocess.run(
                command, cwd=workdir, env=_sandbox_env(), capture_output=True, timeout=timeout
            )
    except subprocess.TimeoutExpired:
        return None
    if proc.returncode != 0 or len(proc.stdout) > MAX_RESULT_BYTES:
        return None
    try:
        return json.loads(proc.stdout)
    except ValueError:
        return None


def _percent(result):
    if not result or not result["total"]:
        return 0
    return round(100 * result["passed"] / result["total"])


def _efficiency(ratio_result, curve):
    if not ratio_result:
        return 0
    for limit, points in curve["steps"]:
        if ratio_result["ratio"] <= limit:
            return points
    return curve["floor"]


def score(code, signature, quality=0):
    task_dir, task = load_task(signature)
    contained = os.environ.get("HARNESS_SANDBOX") != "unsafe-local" and not _is_shipped(code)
    if contained:
        _require_docker()
    with tempfile.TemporaryDirectory(prefix="reflective-evolve-") as workdir:
        candidate = Path(workdir) / "candidate.py"
        candidate.write_text(code, encoding="utf-8")
        candidate.chmod(0o644)  # the container user is not the host user
        visible = _run("tests", task_dir / "visible_tests.py", candidate, workdir, TEST_TIMEOUT_S, contained)
        edge = _run("tests", task_dir / "edge_tests.py", candidate, workdir, TEST_TIMEOUT_S, contained)
        bench = _run("bench", task_dir / "benchmark.py", candidate, workdir, BENCH_TIMEOUT_S, contained)

    scores = [_percent(visible), _percent(edge), _efficiency(bench, task["efficiency_curve"]), quality]
    failed = (visible or {}).get("failed", ["visible suite crashed"]) + (edge or {}).get(
        "failed", ["edge suite crashed"]
    )
    return HarnessResult(scores=scores, total=total_score(scores), failed_tests=failed)
