"""Runs real containers. CI sets SANDBOX_CONTAINER_TESTS=1; everywhere else these are skipped."""
import os
from pathlib import Path

import pytest

from agent import harness

pytestmark = pytest.mark.skipif(os.environ.get("SANDBOX_CONTAINER_TESTS") != "1", reason="container tests run in CI")

SOLUTION = (Path(__file__).parent.parent / "fixtures" / "lru_cache_v3.py").read_text(encoding="utf-8")


@pytest.fixture(autouse=True)
def contained(monkeypatch):
    monkeypatch.delenv("HARNESS_SANDBOX", raising=False)


def scores(prelude):
    # The prelude makes the code differ from anything shipped, so it has to run in a container.
    return harness.score(prelude + "\n" + SOLUTION, "lru-cache").scores


def test_ordinary_code_is_scored():
    assert scores("# not shipped")[:2] == [100, 100]


def test_network_is_blocked_below_python():
    # _socket sidesteps the Python-level patch, so only the container can stop this.
    assert scores("import _socket\n_socket.socket().connect(('1.1.1.1', 53))")[0] == 0


def test_host_files_are_not_visible(tmp_path):
    secret = tmp_path / "secret.txt"
    secret.write_text("key", encoding="utf-8")
    secret.chmod(0o644)
    assert scores(f"open({str(secret)!r}).read()")[0] == 0


def test_filesystem_is_read_only():
    assert scores("open('/tmp/x', 'w').write('x')")[0] == 0


def test_hang_is_killed():
    assert scores("while True: pass")[:3] == [0, 0, 0]
