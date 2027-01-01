from pathlib import Path

import pytest

from agent import harness

SHIPPED = (Path(__file__).parent.parent / "fixtures" / "lru_cache_v3.py").read_text(encoding="utf-8")


def test_unknown_code_is_refused_without_docker(monkeypatch):
    monkeypatch.delenv("HARNESS_SANDBOX", raising=False)
    monkeypatch.setattr(harness.subprocess, "run", _no_docker)
    with pytest.raises(harness.SandboxUnavailable):
        harness.score("import os\n", "lru-cache")


def test_shipped_code_is_recognised_exactly():
    assert harness._is_shipped(SHIPPED)
    assert not harness._is_shipped(SHIPPED + "\nimport os\n")


def test_container_has_no_network_and_cannot_write():
    command = harness.docker_command("n", "tests", harness.TASKS_DIR / "lru_cache" / "edge_tests.py", harness.RUNNER)
    assert command[command.index("--network") + 1] == "none"
    assert "--read-only" in command
    assert all(arg.endswith(",readonly") for arg in command if arg.startswith("type=bind"))


def _no_docker(*args, **kwargs):
    raise OSError("docker not installed")
